import {Swords,Shield,ShieldCheck,Sun,Moon,Volume2,VolumeX,ArrowRight,Gem,Sprout,Settings,Backpack,BookOpen,Compass,Map,House,Ship,Fish,Hammer,FlaskConical,Footprints,Bomb,Wind,Hand,RotateCw,Package,TreePine,Flower2,Mountain,Flame,Castle,Snowflake,Send,Heart,Star,Target,Crosshair,ArrowUp,ChevronRight,ChevronLeft,Check,Gamepad2,MessageCircle,Leaf,ShoppingBag,Pickaxe,UserRound,Wheat,X,UsersRound,Pause,Feather,Play,Scan,Maximize2,Minimize2,CloudRain,CloudFog,MapPin,ScrollText,HandHeart,BookMarked,Sparkles,Sunrise,Shirt,Dog,Globe,MousePointerClick,DoorOpen,BicepsFlexed,Ellipsis,BowArrow,Zap,Clock,Navigation,TextSearch,BringToFront,Move,Eye,Monitor,Music,Utensils,Info,Medal,Focus,MoveUp,HeartPulse,Anchor,Grape,LayoutGrid,Axe,WandSparkles,Sailboat,Waves,Trophy,TentTree,FishSymbol,Flag,Lock} from 'lucide'
const icons={Swords,Shield,ShieldCheck,Sun,Moon,Volume2,VolumeX,ArrowRight,Gem,Sprout,Settings,Backpack,BookOpen,Compass,Map,House,Ship,Fish,Hammer,FlaskConical,Footprints,Bomb,Wind,Hand,RotateCw,Package,TreePine,Flower2,Mountain,Flame,Castle,Snowflake,Send,Heart,Star,Target,Crosshair,ArrowUp,ChevronRight,ChevronLeft,Check,Gamepad2,MessageCircle,Leaf,ShoppingBag,Pickaxe,UserRound,Wheat,X,UsersRound,Pause,Feather,Play,Scan,Maximize2,Minimize2,CloudRain,CloudFog,MapPin,ScrollText,HandHeart,BookMarked,Sparkles,Sunrise,Shirt,Dog,Globe,MousePointerClick,DoorOpen,BicepsFlexed,Ellipsis,BowArrow,Zap,Clock,Navigation,TextSearch,BringToFront,Move,Eye,Monitor,Music,Utensils,Info,Medal,Focus,MoveUp,HeartPulse,Anchor,Grape,LayoutGrid,Axe,WandSparkles,Sailboat,Waves,Trophy,TentTree,FishSymbol,Flag,Lock}
export function icon(id,size=20){
 const glyph=icons[id]||Star
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">'+glyph.map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
}
export const crest=`<svg aria-hidden="true" viewBox="-150 -48 300 96">
 <defs>
  <path id="wing" d="M40 0Q60-3 77-14Q88-21 97-19C73-10 80-8 60-3Q91-3 111-9L99-2L145 0L87 2L100 6Q79 5 67 3L78 8Q54 3 44 3Z"/>
  <path id="ray" d="M0-46L3-31 0-22-3-31ZM0-34V-17"/>
  <linearGradient id="starWash" x2=".28" y2="1"><stop stop-color="#fffacd"/><stop offset=".5" stop-color="#ffe0a4"/><stop offset="1" stop-color="#d19856"/></linearGradient>
 </defs>
 <g fill="none" stroke="url(#starWash)" stroke-width="1.1">
  <circle r="33"/><circle r="28" stroke-dasharray=".3 3.22" stroke-width="1.7"/>
  <path d="M-45 14A46 46 0 0 0 45 14M-45-14A46 46 0 0 1 45-14M0-26L17 0 0 26 -17 0Z" opacity=".58"/>
  <use href="#wing"/><use transform="scale(-1,1)" href="#wing"/>
 </g>
 <g fill="url(#starWash)" stroke="none">
  <use href="#ray"/><use transform="rotate(45)" href="#ray"/><use transform="rotate(90)" href="#ray"/><use transform="rotate(135)" href="#ray"/>
  <use transform="rotate(180)" href="#ray"/><use transform="rotate(225)" href="#ray"/><use transform="rotate(270)" href="#ray"/><use transform="rotate(315)" href="#ray"/>
 </g>
</svg><div class="moonstone"><i></i><i></i><i></i><i></i></div>`
