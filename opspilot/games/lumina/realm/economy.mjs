import {ITEMS, SELL, BUY, RECIPES, MARKET, FORGE, BOARD, bounty} from '../vale/catalog.js';

// The socket layer selects p from the session. Messages never select the actor.
// "price" is the entire fixed lot price. A take/cancel supplies only its ID.
const commands = {
  market:[], buy:['item','qty'], sell:['item','qty'], craft:['item'], bounty:[],
  list:['item','qty','price'], take:['id'], cancel:['id']
};
const exchange = new Set(['market','list','take','cancel']);
// Intake limits apply to new trades. Never discard historic inventory, ordinary
// combat drops or a player's own escrow while returning a cancelled listing.
const ITEM_LIMIT = 1000000, GOLD_LIMIT = 1000000000;
const withinLimit = (old,value,limit) => Number.isSafeInteger(value) && value>=0 &&
  (value<=limit || value<=old);
const positive = (n,limit=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n>0 && n<=limit;
const priceLabel = n => n+(n===1?' crystal':' crystals');
const rejectTrade = msg => ({ok:false,kind:'info',msg});
const atCounter = (p,point) => p.zone==='field' && Math.hypot(p.x-point.x,p.y-point.y)<=point.r;
const stock = (p,item) => {
  // Three starter tonics are personal supplies, never an alt-account faucet.
  const protectedCount = item==='potion' ? 3 : item==='scale' && p.quest!==3 ? 1 : 0;
  return Math.max(0,p[item]-protectedCount);
};
const validTrade = msg => {
  if (!msg || msg.type!=='economy' || typeof msg.op!=='string' || !Object.hasOwn(commands,msg.op)) return false;
  const fields = commands[msg.op];
  if (msg.op!=='market' && !(typeof msg.nonce==='string' && /^[a-zA-Z0-9_-]{8,64}$/.test(msg.nonce))) return false;
  if (!Object.keys(msg).every(k=>k==='type'||k==='op'||k==='nonce'||fields.includes(k))) return false;
  if (fields.includes('item') && !(typeof msg.item==='string' && msg.item.length<=24 &&
      (msg.op==='craft' || Object.hasOwn(ITEMS,msg.item)))) return false;
  if (fields.includes('qty') && !positive(msg.qty,99)) return false;
  if (fields.includes('price') && !positive(msg.price,99999)) return false;
  if (fields.includes('id') && !positive(msg.id)) return false;
  return true;
};

// Unified travelers have a single balance in players.gold. The farm expects a
// coins field in every snapshot. Copy on write so a failed SQL receipt cannot
// change a live player's farm. Unconverted sellers still own both old balances.
export function mirrorWallet(p) {
  if (p.coast && p.farm && p.farm.coins!==p.gold)
    p.farm={...p.farm,coins:p.gold};
  return p;
}

export function economy(store,online,p,msg,now) {
  if (!p || online.get(p.id)!==p || !p.socket || !(p.expires>now)) return rejectTrade('Sign in again.');
  if (!validTrade(msg)) return rejectTrade('Check the item, quantity and price.');
  const {op,nonce} = msg;
  const local = store.offline===true;
  if (local && exchange.has(op)) return rejectTrade('The player market requires an online realm.');
  const counter = op==='craft'?FORGE:op==='bounty'?BOARD:MARKET;
  if (!atCounter(p,counter)) return rejectTrade('Move closer to the counter in Dawnwell.');
  function refresh() {
    if (p.marketReadAt && now-p.marketReadAt<500) return rejectTrade('');
    p.marketReadAt=now;
    p.socket.send({type:'market',listings:store.market()});
    return {ok:true,kind:'info',msg:''};
  }
  if (op==='market') return refresh();

  // All checks that depend on persisted state and both parties' writes occur
  // under BEGIN IMMEDIATE. Publish changes to live objects only after COMMIT.
  const actor={...p};
  let seller, credited, payment=0;
  const result = store.atomic(() => {
    const receipts=actor.offlineReceipts ?? [];
    if (local ? receipts.includes(nonce) : store.seen(p.id,nonce)) return rejectTrade('Already recorded.');
    const last = local ? actor.offlineTradeAt : store.tradedAt(p.id);
    if (last && now-last<300) return rejectTrade('Give the merchant a moment.');
    let {item,qty=1} = msg;
    let listing=null, text='';
    if (op==='buy' || op==='sell') {
      const vendor = op==='buy'?BUY:SELL;
      if (!Object.hasOwn(vendor,item)) return rejectTrade('Pip does not carry this item.');
      const total = qty*vendor[item];
      if (op==='buy') {
        if (actor.gold<total) return rejectTrade('Not enough crystals.');
        actor.gold-=total;
        actor[item]+=qty;
        text='Bought '+qty+' × '+ITEMS[item]+' for '+total+' crystals.';
      } else {
        if (stock(actor,item)<qty) return rejectTrade('Not enough spare supplies.');
        actor.gold+=total;
        actor[item]-=qty;
        text='Sold '+qty+' × '+ITEMS[item]+' for '+total+' crystals.';
      }
    } else if (op==='craft') {
      const recipe=RECIPES.find(r=>r.id===item);
      if (!recipe) return rejectTrade('Unknown recipe.');
      if (recipe.tier && actor.gear!==recipe.tier-1) return rejectTrade('Forge upgrades in order.');
      const parts=Object.entries(recipe.cost);
      if (actor.gold<recipe.gold || parts.some(([id,n])=>stock(actor,id)<n))
        return rejectTrade('Gather more materials or crystals first.');
      for (const [id,n] of parts) actor[id]-=n;
      actor.gold-=recipe.gold;
      if (recipe.tier) actor.gear=recipe.tier;
      else actor.potion++;
      actor.crafting++;
      text='Made '+recipe.name+'.';
    } else if (op==='bounty') {
      const job=bounty(now);
      if (actor.contract>=job.day) return rejectTrade('Today’s contract is complete.');
      item=job.item;
      qty=job.qty;
      if (stock(actor,item)<qty) return rejectTrade('Bring '+qty+' × '+ITEMS[item]+' to Reed.');
      actor[item]-=qty;
      actor.gold+=job.gold;
      actor.contract=job.day;
      text='Contract complete. +'+job.gold+' crystals.';
    } else if (op==='list') {
      if (stock(actor,item)<qty) return rejectTrade('Not enough spare supplies.');
      const book=store.market();
      if (book.filter(row=>row.owner===p.id).length>=5) return rejectTrade('Five lots already listed.');
      if (book.length>=60) return rejectTrade('The market is full. Try again later.');
      actor[item]-=qty;
      text='Listed '+qty+' × '+ITEMS[item]+' for '+priceLabel(msg.price)+'.';
    } else {
      const lot=store.offer(msg.id);
      if (!lot) return rejectTrade('That lot is no longer available.');
      listing=lot.id;
      item=lot.item;
      qty=lot.qty;
      if (op==='cancel') {
        if (lot.owner!==p.id) return rejectTrade('Only the seller can withdraw this lot.');
        text='Lot withdrawn. Your items are back in your pack.';
      } else {
        if (lot.owner===p.id) return rejectTrade('Withdraw your own lot instead.');
        if (actor.gold<lot.price) return rejectTrade('Not enough crystals.');
        seller=online.get(lot.owner) || store.player(lot.owner);
        payment=lot.price;
        actor.gold-=payment;
        if (!seller || !withinLimit(seller.gold,seller.gold+payment,GOLD_LIMIT))
          return rejectTrade('The seller cannot receive more crystals.');
        text='Bought '+qty+' × '+ITEMS[item]+' for '+priceLabel(payment)+'.';
      }
      actor[item]+=qty;
    }
    // No rejection path below this point may follow a partial database write.
    if (!withinLimit(p.gold,actor.gold,GOLD_LIMIT)) return rejectTrade('Spend some crystals first.');
    const limit = op==='cancel'?Number.MAX_SAFE_INTEGER:ITEM_LIMIT;
    if (!Object.keys(ITEMS).every(k=>withinLimit(p[k],actor[k],limit)))
      return rejectTrade('Make room in your pack first.');
    if (op==='list') listing=store.list(p.id,item,qty,msg.price,now);
    if (op==='take' || op==='cancel') store.settle(listing,op==='take'?p.id:null,now);
    if (seller) {
      credited=mirrorWallet({...seller,gold:seller.gold+payment});
      store.save(credited);
    }
    if (local) {
      actor.offlineReceipts=[...receipts.slice(-49),nonce];
      actor.offlineTradeAt=now;
    } else {
      store.record(p.id,nonce,op,listing,item,qty,actor.gold-p.gold,actor.gold,now);
    }
    store.save(mirrorWallet(actor));
    return {ok:true,kind:'loot',msg:text};
  });
  if (!result.ok) {
    // A buyer may have acted on a listing from before reconnect. Never change
    // their balance in that case. Return a fresh, rate-limited order book.
    if (exchange.has(op)) refresh();
    return result;
  }
  Object.assign(p,actor);
  if (seller) {
    Object.assign(seller,credited);
    seller.socket?.send({type:'toast',kind:'loot',msg:'Your lot sold. +'+priceLabel(payment)+'.'});
  }
  if (exchange.has(op)) {
    const update={type:'market',listings:store.market()};
    for (const peer of online.values()) if (atCounter(peer,MARKET)) peer.socket.send(update);
  }
  return result;
}
