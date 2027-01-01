/* ws
Copyright (c) 2011 Einar Otto Stangvik <einaros@gmail.com>
Copyright (c) 2013 Arnout Kazemier and contributors
Copyright (c) 2016 Luigi Pinca and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

*/
import {createRequire as nodeRequire} from "node:module";const require=nodeRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
      kListener: Symbol("kListener"),
      kStatusCode: Symbol("status-code"),
      kWebSocket: Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source2, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source2[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data2) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data2)) return data2;
      let buf;
      if (data2 instanceof ArrayBuffer) {
        buf = new FastBuffer(data2);
      } else if (ArrayBuffer.isView(data2)) {
        buf = new FastBuffer(data2.buffer, data2.byteOffset, data2.byteLength);
      } else {
        buf = Buffer.from(data2);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source2, mask, output, offset, length) {
          if (length < 48) _mask(source2, mask, output, offset, length);
          else bufferUtil.mask(source2, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = Symbol("kDone");
    var kRun = Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = Symbol("permessage-deflate");
    var kTotalLength = Symbol("total-length");
    var kCallback = Symbol("callback");
    var kBuffers = Symbol("buffers");
    var kError = Symbol("error");
    var zlibLimiter;
    var PerMessageDeflate = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       * @param {Boolean} [isServer=false] Create the instance in either server or
       *     client mode
       * @param {Number} [maxPayload=0] The maximum allowed message length
       */
      constructor(options, isServer, maxPayload) {
        this._maxPayload = maxPayload | 0;
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._isServer = !!isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers2) {
        const opts = this._options;
        const accepted = offers2.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && !params.client_max_window_bits) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response2) {
        const params = response2[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key2) => {
            let value = params[key2];
            if (value.length > 1) {
              throw new Error(`Parameter "${key2}" must have only a single value`);
            }
            value = value[0];
            if (key2 === "client_max_window_bits") {
              if (value !== true) {
                const num = +value;
                if (!Number.isInteger(num) || num < 8 || num > 15) {
                  throw new TypeError(
                    `Invalid value for parameter "${key2}": ${value}`
                  );
                }
                value = num;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key2}": ${value}`
                );
              }
            } else if (key2 === "server_max_window_bits") {
              const num = +value;
              if (!Number.isInteger(num) || num < 8 || num > 15) {
                throw new TypeError(
                  `Invalid value for parameter "${key2}": ${value}`
                );
              }
              value = num;
            } else if (key2 === "client_no_context_takeover" || key2 === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key2}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key2}"`);
            }
            params[key2] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data2, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data2, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data2, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data2, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data2, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key2 = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key2] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key2];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data2);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const data3 = bufferUtil.concat(
            this._inflate[kBuffers],
            this._inflate[kTotalLength]
          );
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data3);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data2, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key2 = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key2] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key2];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data2);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data3 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data3 = new FastBuffer(data3.buffer, data3.byteOffset, data3.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data3);
        });
      }
    };
    module.exports = PerMessageDeflate;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      if (this[kError]) {
        this[kCallback](this[kError]);
        return;
      }
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._opcode === 8 && this._state == GET_INFO) return cb();
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) return this._buffers.shift();
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        const dst = Buffer.allocUnsafe(n);
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        const buf = this.consume(2);
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data2 = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data2 = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data2, this._mask);
          }
        }
        if (this._opcode > 7) {
          this.controlMessage(data2, cb);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data2, cb);
          return;
        }
        if (data2.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data2);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data2, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        perMessageDeflate.decompress(data2, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data2;
          if (this._binaryType === "nodebuffer") {
            data2 = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data2 = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data2 = new Blob(fragments);
          } else {
            data2 = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data2, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data2, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data2, cb) {
        if (this._opcode === 8) {
          if (data2.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data2.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data2.buffer,
              data2.byteOffset + 2,
              data2.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data2);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data2);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var PerMessageDeflate = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data2, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data2 === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data2 = Buffer.from(data2);
            dataLength = data2.length;
          }
        } else {
          dataLength = data2.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) return [target, data2];
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (skipMasking) return [target, data2];
        if (merge) {
          applyMask(data2, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data2, mask, data2, 0, dataLength);
        return [target, data2];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data2, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data2 === void 0 || !data2.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data2);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data2 === "string") {
            buf.write(data2, 2);
          } else {
            buf.set(data2, 2);
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data2, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data2 === "string") {
          byteLength = Buffer.byteLength(data2);
          readOnly = false;
        } else if (isBlob(data2)) {
          byteLength = data2.size;
          readOnly = false;
        } else {
          data2 = toBuffer(data2);
          byteLength = data2.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data2)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data2, false, options, cb]);
          } else {
            this.getBlobData(data2, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data2, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data2, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data2, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data2 === "string") {
          byteLength = Buffer.byteLength(data2);
          readOnly = false;
        } else if (isBlob(data2)) {
          byteLength = data2.size;
          readOnly = false;
        } else {
          data2 = toBuffer(data2);
          byteLength = data2.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data2)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data2, false, options, cb]);
          } else {
            this.getBlobData(data2, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data2, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data2, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data2, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data2 === "string") {
          byteLength = Buffer.byteLength(data2);
          readOnly = false;
        } else if (isBlob(data2)) {
          byteLength = data2.size;
          readOnly = false;
        } else {
          data2 = toBuffer(data2);
          byteLength = data2.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data2)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data2, this._compress, opts, cb]);
          } else {
            this.getBlobData(data2, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data2, this._compress, opts, cb]);
        } else {
          this.dispatch(data2, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data2 = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data2, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data2, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data2, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data2, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data2, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = Symbol("kCode");
    var kData = Symbol("kData");
    var kError = Symbol("kError");
    var kMessage = Symbol("kMessage");
    var kReason = Symbol("kReason");
    var kTarget = Symbol("kTarget");
    var kType = Symbol("kType");
    var kWasClean = Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data2, isBinary) {
            const event3 = new MessageEvent("message", {
              data: isBinary ? data2 : data2.toString()
            });
            event3[kTarget] = this;
            callListener(handler, this, event3);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event3 = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event3[kTarget] = this;
            callListener(handler, this, event3);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event3 = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event3[kTarget] = this;
            callListener(handler, this, event3);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event3 = new Event("open");
            event3[kTarget] = this;
            callListener(handler, this, event3);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event3) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event3);
      } else {
        listener.call(thisArg, event3);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push2(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers2 = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start2 = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start2 === -1) start2 = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start2 !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start2 === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start2, end);
            if (code === 44) {
              push2(offers2, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start2 = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start2 === -1) start2 = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start2 !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start2 === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push2(params, header.slice(start2, end), true);
            if (code === 44) {
              push2(offers2, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start2 = end = -1;
          } else if (code === 61 && start2 !== -1 && end === -1) {
            paramName = header.slice(start2, i);
            start2 = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start2 === -1) start2 = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start2 === -1) start2 = i;
            } else if (code === 34 && start2 !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start2 === -1) start2 = i;
          } else if (start2 !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start2 === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start2, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push2(params, paramName, value);
            if (code === 44) {
              push2(offers2, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start2 = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start2 === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start2, end);
      if (extensionName === void 0) {
        push2(offers2, token, params);
      } else {
        if (paramName === void 0) {
          push2(params, token, true);
        } else if (mustUnescape) {
          push2(params, paramName, token.replace(/\\/g, ""));
        } else {
          push2(params, paramName, token);
        }
        push2(offers2, extensionName, params);
      }
      return offers2;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension) => {
        let configurations = extensions[extension];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https = __require("https");
    var http = __require("http");
    var net = __require("net");
    var tls = __require("tls");
    var { randomBytes: randomBytes2, createHash: createHash2 } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var closeTimeout = 30 * 1e3;
    var kAborted = Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address2, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address2 !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            protocols = [];
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              protocols = [];
            } else {
              protocols = [protocols];
            }
          }
          initAsClient(this, address2, protocols, options);
        } else {
          this._autoPong = options.autoPong;
          this._isServer = true;
        }
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate.extensionName]) {
          this._extensions[PerMessageDeflate.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data2) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._readyState = _WebSocket.CLOSING;
        this._sender.close(code, data2, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data2, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data2 === "function") {
          cb = data2;
          data2 = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data2 === "number") data2 = data2.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data2, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data2 || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data2, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data2 === "function") {
          cb = data2;
          data2 = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data2 === "number") data2 = data2.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data2, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data2 || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data2, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data2 === "number") data2 = data2.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data2, cb);
          return;
        }
        const opts = {
          binary: typeof data2 !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data2 || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address2, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        protocolVersion: protocolVersions[1],
        maxPayload: 100 * 1024 * 1024,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      websocket._autoPong = opts.autoPong;
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address2 instanceof URL2) {
        parsedUrl = address2;
      } else {
        try {
          parsedUrl = new URL2(address2);
        } catch (e) {
          throw new SyntaxError(`Invalid URL: ${address2}`);
        }
      }
      if (parsedUrl.protocol === "http:") {
        parsedUrl.protocol = "ws:";
      } else if (parsedUrl.protocol === "https:") {
        parsedUrl.protocol = "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key2 = randomBytes2(16).toString("base64");
      const request = isSecure ? https.request : http.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key2,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate(
          opts.perMessageDeflate !== true ? opts.perMessageDeflate : {},
          false,
          opts.maxPayload
        );
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        opts.auth = `${parsedUrl.username}:${parsedUrl.password}`;
      }
      if (isIpcUrl) {
        const parts = opts.path.split(":");
        opts.socketPath = parts[0];
        opts.path = parts[1];
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key3, value] of Object.entries(headers)) {
              options.headers[key3.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        req = websocket._req = request(opts);
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res) => {
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address2);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest2 = createHash2("sha1").update(key2 + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest2) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data2, cb) {
      if (data2) {
        const length = isBlob(data2) ? data2.size : toBuffer(data2).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeMessage = reason;
      websocket._closeCode = code;
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data2, isBinary) {
      this[kWebSocket].emit("message", data2, isBinary);
    }
    function receiverOnPing(data2) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong) websocket.pong(data2, !this._isServer, NOOP);
      websocket.emit("ping", data2);
    }
    function receiverOnPong(data2) {
      this[kWebSocket].emit("pong", data2);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      let chunk;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && (chunk = websocket._socket.read()) !== null) {
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data2 = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data2)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish3() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start2 = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start2 === -1) start2 = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start2 !== -1) end = i;
        } else if (code === 44) {
          if (start2 === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start2, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start2 = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start2 === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start2, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http = __require("http");
    var { Duplex } = __require("stream");
    var { createHash: createHash2 } = __require("crypto");
    var extension = require_extension();
    var PerMessageDeflate = require_permessage_deflate();
    var subprotocol = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxPayload: 100 * 1024 * 1024,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
            res.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index2 = req.url.indexOf("?");
          const pathname = index2 !== -1 ? req.url.slice(0, index2) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key2 = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = +req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key2 === void 0 || !keyRegex.test(key2)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== 13 && version !== 8) {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate(
            this.options.perMessageDeflate,
            true,
            this.options.maxPayload
          );
          try {
            const offers2 = extension.parse(secWebSocketExtensions);
            if (offers2[PerMessageDeflate.extensionName]) {
              perMessageDeflate.accept(offers2[PerMessageDeflate.extensionName]);
              extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === 8 ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key2,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key2, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key2, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest2 = createHash2("sha1").update(key2 + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest2}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate.extensionName]) {
          const params = extensions[PerMessageDeflate.extensionName].params;
          const value = extension.format({
            [PerMessageDeflate.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map2) {
      for (const event3 of Object.keys(map2)) server.on(event3, map2[event3]);
      return function removeListeners() {
        for (const event3 of Object.keys(map2)) {
          server.removeListener(event3, map2[event3]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/glass-lane.js
var testimony = {
  settlement: ["Laundry line", "A shirt has been let out at the shoulders six times. Inside the collar, in ink that survived the sea, someone wrote 47 Glass Lane.", "Lodge bench", "A carpenter has cut the legs to four different lengths. In the lower streets every floor leans toward the drain."],
  gale: ["Pay bell", "Four brass teeth are missing from the dial. The workers still have to pull the chain through the gap.", "Red float", "A pilot has scratched a boatful of names under the red paint. The Admiralty counted this run as empty. Finch is last on the list."],
  wicklight: ["Kiln invoice", "Six hours billed, one delivered. The other five went down a pipe marked FLOOD RELIEF. The arrow points away from Honeybell.", "Cold oven", "A little bronze pan spins on the exhaust. Three villages still send their flatbread here at low tide."],
  glassfin: ["Diver\u2019s glove", "The fingers are quilted with lead. Clear ice gives back the last sound you made against it.", "Split lens", "Two beams through a single crack. One falls on the channel, the other on a flight of steps below the water."],
  bellspire: ["Intake grille", "A comb, three buttons and a tooth from a child\u2019s wooden saw. The pumps draw from somewhere people live.", "Watch slate", "Sen has entered a lamp failure every midnight. Opposite each entry an unfamiliar hand has written, \u201CThank you.\u201D"],
  orchid: ["Pollen trap", "Moths gathered in a perfect line over the drowned road. Lark traced the line onto sailcloth before sunrise.", "Bell flower", "At eleven the flowers close. At eleven they close again. A bee sleeps through the second shift."],
  ember: ["Powder warrant", "The last blast had two fuses. The Guild paid for one. The second bears the small blue stamp of a lamp inspector.", "Three nails", "Three white nails mark a safe doorway. These have been pulled out and driven into a raft."],
  caldera: ["Listening stool", "Sit here, the Wardens say, with both feet off the ground. The first knock you hear belongs to the quarry. The second is an answer.", "Blue tile", "Its underside bears the maker\u2019s thumbprint twice. A second firing would have cracked the glaze."],
  frost: ["Return trail", "Two sets of tracks cross the snow, one walking backward. The Rangers count smoke on the way out and cold chimneys on the way home.", "Parcel sled", "A medicine crate stands on each runner. The runners are marked Port and Starboard in a pilot\u2019s careful hand."],
  lagoon: ["Drowned choir", "A moon ray mouths a counting rhyme. On forty-seven it stops to listen.", "Salt organ", "One pipe smells of laundry soap. Its lowest note makes the iron gates in Honeybell shake."],
  rime: ["Ice register", "At the first thaw the ledger floated to the surface, dry inside. Every space for a tenant had been waxed shut.", "Ranger\u2019s mitten", "A pilot embroidered a blue cross on the thumb. Hold it against the horizon to measure the reach of the hospital light."],
  cinder: ["Glass mould", "The same mould fits a lens and a dinner plate. On the day of the flood the foundry stopped taking orders for plates.", "Foundry token", "One basket of cooling slag bought a family an hour beside the kilns. Half the tokens have been sawn in two."],
  falls: ["Bamboo scale", "Each knot marks a winter flood. For the last six years the knots have grown closer together.", "Cradle hook", "The hook fits a windowsill. The basket beneath it holds a dozen little life belts woven from river reeds."],
  solar: ["Court roll", "A clerk struck out every house without a deed. The fine for failing to light the stairs was left intact.", "Gold weight", "A single warm coin holds the scale level against a bowl of seawater. The balance tips when the beacon turns."],
  orbit: ["Transit chart", "The stars crossed the meridian on time. The only clock that lost an hour was the one the ferrymen used.", "Night spool", "The watch sent six flashes to the harbor. Five came back from below the waterline."]
};
var stations = Object.entries(testimony).flatMap(([zone, pair2], i) => [-1, 1].map((side, j) => ({
  zone,
  side,
  id: zone + (j ? "-east" : "-west"),
  name: pair2[j * 2],
  text: pair2[j * 2 + 1],
  x: 31 * side,
  z: 7 - (i + 2 * j) % 4 * 6,
  shape: (i + j) % 3,
  action: "witness",
  range: 2.6
})));
var readMark = (p, q) => !!p.catalog?.["station:" + q.id];
var stationCount = (p) => stations.filter((q) => readMark(p, q)).length;
var stationPoints = (p) => stations.filter((q) => q.zone === p.zone).map((q) => ({ ...q, name: (q.side < 0 ? "West \xB7 " : "East \xB7 ") + q.name + (readMark(p, q) ? " \u2713" : "") }));
function witness(w, p, q, ctx) {
  if (readMark(p, q)) return q.text;
  p.catalog["station:" + q.id] = true;
  const total2 = stationCount(p);
  p.inv.crystal += 3;
  if (total2 === stations.length) p.inv.prismglass = (p.inv.prismglass || 0) + 5;
  w.rewardCheckpoint = true;
  ctx.emit({ type: "quest", zone: p.zone, who: p.id, x: q.x, z: q.z });
  return total2 === stations.length ? "All 30 testimonies \xB7 +5 prism glass" : "Copied to Glass Lane \xB7 " + total2 + "/" + stations.length + " \xB7 +3 crystals";
}
var source = {
  mira: [
    "A shirt for Number 47",
    "I let that collar out every winter. Find the laundry line west of Willowstead, then take the west stair at Bellspire. I want to see what they printed over our address.",
    [["Check the west laundry line in Willowstead", "station:settlement-west"], ["Print the erased register at Bellspire", "bell:print"]],
    "I thought I\u2019d put my name back first. But look. There\u2019s a whole page of lodgers. Pass me that pen."
  ],
  finch: [
    "An empty boat",
    "They paid me to tow an empty boat from Galehaven. Thirty hands helped me pull it in. Find my red float on the east headland. Take a Blackwake patrol\u2019s record to prove the run.",
    [["Read the red float east of Galehaven", "station:gale-east"], ["Defeat any Blackwake patrol", "corsair"]],
    "Keep my hook. I went through every window on that street. The captain called it burglary till I brought his mother aboard."
  ],
  pearl: [
    "Five hours short",
    "My light works underwater. Theirs ought to. Follow the invoice west of Wicklight and the split lens east of Glassfin, then set the beam at Lantern Crown.",
    [["Read the west kiln invoice on Wicklight", "station:wicklight-west"], ["Inspect the east lens on Glassfin", "station:glassfin-east"], ["Choose a beam at Lantern Crown", "bell:route"]],
    "You know who\u2019s in the dark now. Good. The rest of us can take turns carrying a lamp."
  ]
};
var caseIds = Object.keys(source);
function caseFile(p, id) {
  if (!Object.hasOwn(source, id)) return;
  const [title, story2, steps, end] = source[id], c = p.catalog || {};
  const done = !!c["case:" + id], started = !!c["lead:" + id];
  const missing = steps.find(([, key2]) => key2 === "corsair" ? !Object.keys(c).some((k) => k.startsWith("corsair:") && c[k]) : !c[key2]);
  const ready = started && !done && !missing;
  const closing = id === "pearl" && c["bell:finale"] ? "One lamp for the crossing and one for the doorstep. Tonight we have both." : end;
  return {
    title,
    story: story2,
    started,
    done,
    ready,
    next: !started ? "Ask about Glass Lane" : done ? "Filed" : missing?.[0] || "Return with the evidence",
    key: missing?.[1],
    answer: done ? closing : !started ? story2 : ready ? "You found it. Let me see." : story2 + " " + missing[0] + "."
  };
}
var lines = {
  pipkin: "Pay the roots, they say. Six bags of spent shards went under this bed. I know because the peas keep tapping six times against the glass.",
  clove: "I serve supper twice at eleven. On the second sitting I leave the salt off. The rowers get enough on the way here.",
  flint: "The Doorplate Office wanted me to melt down forty-seven. I sent back a lump of slag. One good thing about horns. Nobody asks twice.",
  lark: "A lamp for every crossing. Our mistake was letting the lamp office decide what counted as a crossing.",
  rosie: "Don\u2019t whistle over dry steps. My gran did it once and all the stairwells sang back.",
  ivo: "Four jumps of a quarter hour on the quay clock. My wings recorded one uninterrupted night. Somebody owes me four tea breaks."
};
function testimonyLine(p, id) {
  if (id === "pearl" && p.catalog?.["case:pearl"] && p.catalog?.["bell:finale"]) return p.catalog["bell:paired"] === "homes" ? "I held a lantern up to the kitchen window. A whole line of boats followed me home." : "The pilot came in for my mother. Stayed to mend her steps, too.";
  if (id === "pearl" && p.catalog?.["case:pearl"]) return p.catalog["bell:route"] === "homes" ? "I can see the bottom step again. I\u2019m taking my light out to the hospital boats tonight." : "The hospital boats can see the bar. I\u2019ve hung my own light over the flooded steps so the night shift can wade home.";
  return caseFile(p, id)?.answer || lines[id];
}
function recordTestimony(p, id) {
  const file = caseFile(p, id);
  if (!file || file.done) return;
  p.catalog ??= {};
  if (!file.started) p.catalog["lead:" + id] = true;
  else if (file.ready) {
    p.catalog["case:" + id] = true;
    p.inv.crystal += 24;
    p.xp += 30;
  }
}

// src/earshot.js
var earshot = 5.8;
var speaker = (q) => q?.action === "talk" || !!q?.npc && ["frontier", "district"].includes(q.action);
var listening = /* @__PURE__ */ new WeakMap();
function beginTalk(p, q) {
  listening.delete(p);
  if (speaker(q) && Math.hypot(p.x - q.x, p.z - q.z) <= q.range + 0.2) listening.set(p, { zone: p.zone, id: q.id, action: q.action });
}
function inEarshot(p, q) {
  const s = listening.get(p);
  return !!s && !!q && s.zone === p.zone && s.id === q.id && s.action === q.action && Math.hypot(p.x - q.x, p.z - q.z) <= earshot;
}
function checkTalk(p, lookup) {
  const s = listening.get(p);
  if (s && (p.travel || p.hp <= 0 || p.duel || s.zone !== p.zone || !inEarshot(p, lookup(s)))) listening.delete(p);
}

// src/frontier-solids.js
var streets = {
  rime: { shops: [-16, -8, 8, 16], landmarks: [[-17, 7], [-17, -8], [17, 7], [17, -8]] },
  cinder: { shops: [-18, -8, 8, 17], landmarks: [[-19, 5], [-12, -6], [13, 9], [19, -10]] },
  falls: { shops: [-17, -8, 8, 18], landmarks: [[-13, 9], [-19, -8], [17, 1], [12, -10]] },
  solar: { shops: [-18, -8, 8, 18], landmarks: [[-12, 5], [-18, -12], [12, 5], [18, -12]] },
  orbit: { shops: [-16, -8, 8, 17], landmarks: [[-11, 6], [-17, -4], [17, -4], [11, 6]] }
};
var frontierSolids = Object.fromEntries(Object.entries(streets).map(([id, { shops: shops2, landmarks }]) => [id, [
  ...shops2.map((x) => ({ x, z: 16.6, w: 5.6, d: 2.45 })),
  ...landmarks.map(([x, z]) => ({ x, z, w: 3.4, d: 3.4 }))
]]));

// src/frontier-houses.js
var trades = [
  // Profession, icon, two local workstations, stock, order of work, final search clue.
  ["Herbalist", "FlaskConical", "Herb rack", "Copper still", "potion", "bramble", "ab", "Look beneath the copper coil."],
  ["Smith", "Hammer", "Kiln", "Anvil", "ore", "bomb", "ab", "Knock on the hollow base of the anvil."],
  ["Grower", "Sprout", "Seed trays", "Rain barrel", "roseSeed", "melonSeed", "ba", "Something rattles inside a seed tray."],
  ["Innkeeper", "Utensils", "Oven", "Pantry", "fish", "apple", "ba", "The oven has a loose brick."],
  ["Clockmaker", "Clock", "Escapement", "Chimes", "fir", "essence", "ab", "The fourth bell has a false clapper."],
  ["Archivist", "BookOpen", "Folio stand", "Chart drawer", "pearl", "wardDraught", "ba", "Run a claw under the drawer."],
  ["Weaver", "Shirt", "Loom", "Dye bath", "honey", "lilySeed", "ba", "There is a linen pouch in the shuttle."],
  ["Light keeper", "Sunrise", "Beacon", "Lens cradle", "sonarFlare", "scale", "ba", "A gold glint in the lens mount catches your eye."]
];
var streets2 = {
  rime: [
    ["Blue Thaw", "Vika", "Frostbite", "My sled team came back with ice between their toes.", "Crush blue mint", "Distill a paw balm"],
    ["Fang & Flint", "Rune", "Grip the ice", "Our ice pilots skid on the first turn. Make a set of steel claws.", "Heat the runners", "Hammer four claws"],
    ["Snowdrop House", "Anja", "Glass roots", "The first snowdrops split their pots last spring. Let\u2019s grow them in ice.", "Plant in the ice cups", "Freeze a row of cups"],
    ["The Ninth Floe", "Bjorn", "A passenger short", "An extra cub climbed off the ferry. I promised him a hot breakfast.", "Bake the fish pie", "Find the smallest pie dish", "fish"],
    ["The White Minute", "Siv", "Watch change", "Time stops when the fourth bell rings. Can we borrow a second?", "Free the frozen gear", "Wind the echo bell"],
    ["Tusk Archive", "Iska", "Footprints in blue", "Each winter Skadi walks a new route. Mark the safest crossing.", "Press the track print", "Find the narrow pass"],
    ["Aurora Loom", "Freya", "Dawn scarves", "The young pilots need a way to spot each other in a whiteout.", "Weave a pilot scarf", "Mix a luminous blue", "essence"],
    ["Whalelight", "Nils", "A call below", "Our lamp frightens the young whales. Filter its light through ice.", "Send a soft pulse", "Grind the frost lens"]
  ],
  cinder: [
    ["Sootleaf", "Tilla", "Ash cough", "Ash clouds are rolling down from the ridge. My miners need a clear breath.", "Pick sweet sootleaf", "Brew the miner\u2019s tea"],
    ["Red Rivet", "Brin", "A cooler grip", "My tongs melted right into the last casting. We need a longer pair.", "Fire the ingot", "Draw out the handles", "ore"],
    ["Coal Garden", "Neri", "After the fire", "The cinder lilies bloom only after a burn. Their ash must be cold.", "Scatter lily bulbs", "Douse the coals"],
    ["Copper Ladle", "Pax", "A mouth of fire", "Varka once sneezed a spark into my hot sauce. Try my gentler recipe.", "Roast the peppers", "Peel a sweet apple", "apple"],
    ["Second Spark", "Dara", "Shift whistle", "One furnace cools when another wakes. Get them ticking together.", "Link the wheels", "Test the twin bells"],
    ["Basalt Press", "Otto", "Ink of stone", "Someone cut a love letter into the lava. Make a print before the next flow.", "Pull a charcoal print", "Trace the fresh cracks"],
    ["Molten Thread", "Roux", "Fireproof", "A fisher wants a net for the lava stream. Glass thread might hold.", "Braid the glass net", "Cool the new fibers"],
    ["Ash Lantern", "Enna", "Through the smoke", "An ore barge is lost in the plume. Split the flame into two beams.", "Light the twin fires", "Fit a prism"]
  ],
  falls: [
    ["Rainroot", "Pia", "Feather tonic", "A rainwing with a bent feather is nesting under the eaves.", "Strip a reed stem", "Prepare a wing splint"],
    ["River Teeth", "Jin", "The snag", "A flood left a log across the hatchery. Let\u2019s make a saw.", "Temper the blade", "Cut river teeth"],
    ["Fern Ferry", "Momo", "Floating grove", "We lose all our fruit trees in the floods. Start a floating orchard.", "Tie down the saplings", "Float a cedar raft", "fir"],
    ["Tea & Timber", "Bo", "A rainy evening", "My tea tastes like river water after a storm. Toast the leaves first.", "Toast the tea", "Unwrap the tea bricks"],
    ["Drip Clock", "Sana", "A measure of rain", "Three drops mean rain. Four mean a flood. I lost count last night.", "Set the water wheel", "Ring the flood alarm"],
    ["Bamboo Ledger", "Kei", "Lost tributary", "My mother ferried eggs upstream in a leaf. Help me record her path.", "Bind the river atlas", "Unroll the old sketch"],
    ["Kingfisher Silk", "Yumi", "Birdsong", "The hatchlings sleep best under blue cloth. I owe the warden a dozen blankets.", "Finish the canopy", "Stir in berry juice", "bramble"],
    ["Canopy Watch", "Tao", "Flight school", "The chicks fly toward any light. Turn ours inland before their first leap.", "Flash a green signal", "Tilt the lens uphill"]
  ],
  solar: [
    ["Saffron Sun", "Samra", "Cool sand", "The dancers perform barefoot at noon. I can cool their steps with saffron.", "Grind saffron", "Blend a cooling oil"],
    ["Gilt Edge", "Rafi", "The broken scale", "An old bronze scale from the palace weighs every pearl twice.", "Melt the bent arm", "Balance the weights"],
    ["Mosaic Seeds", "Leila", "A garden in stone", "The vanished courtyard had a pattern of living gold. Let\u2019s restore it.", "Arrange sunflowers", "Fill the channels"],
    ["Half Moon", "Faris", "Honey cakes", "Dusk visitors ask for the cakes my grandmother served at dawn.", "Glaze the cakes", "Fold in the honey", "honey"],
    ["Dial House", "Yara", "Noon shadow", "A mirror sends the sundial backward. Reverse the clock instead.", "Reverse the wheel", "Sound the noon bell"],
    ["Sunken Stacks", "Malik", "The last regent", "A water stain covers the regent\u2019s name. Hold the page to the sun.", "Copy the revealed name", "Find the royal register"],
    ["The Golden Hem", "Asha", "Royal blue", "Aurex sheds gilded scales. One will set the color in this sash.", "Weave a court sash", "Dissolve the scale", "scale"],
    ["West Ray", "Nour", "Borrowed dawn", "The court has no west window. Send the last light through the east gate.", "Catch the sunset", "Align the mirror"]
  ],
  orbit: [
    ["Moonmilk", "Elio", "A cup of sleep", "The night crew forgets to rest while Vesper is bright.", "Clip moon petals", "Steep a sleep draught"],
    ["Meteor Works", "Lux", "Weightless", "My hammer floats when a comet passes. Give it a counterweight.", "Soften the meteor", "Shape a heavy ring"],
    ["Zero Garden", "Iris", "Three moons", "The moon lilies open three times a night. Catch their dew at first light.", "Sow the wet seeds", "Bottle the first dew"],
    ["Little Comet", "Puck", "Tail of sugar", "Travelers leave crumbs all over the sky bridge. Can we make sticky buns?", "Fire the sugar glaze", "Knead the dough"],
    ["Leap Second", "Aster", "Missing hour", "The Star Engine skipped a tooth. A sliver of gold could replace it.", "Fit a golden tooth", "Chime the lost hour", "ore"],
    ["Black Sky", "Vega", "The tiny star", "A child gave me a chart no bigger than a thumbnail. I need a lens to read it.", "Transcribe the tiny star", "Polish a pearl lens", "pearl"],
    ["Night Shuttle", "Mirae", "Dark between", "A patch of black sky came loose. Stitch the constellations back into it.", "Sew the star field", "Prepare a midnight dye"],
    ["Last Orbit", "Cosmo", "Signal home", "A ship vanished past the engine. Send a beam to guide its crew back.", "Send three pulses", "Focus on the far ring"]
  ]
};
var wares = {
  potion: [11, "HeartPulse", "Restore health in battle"],
  bramble: [7, "Grape", "Preserves and healing tonics"],
  ore: [11, "Pickaxe", "Bindings and fire flasks"],
  bomb: [10, "Bomb", "Explode powder stores"],
  roseSeed: [10, "Flower2", "Grow roses for an arch"],
  melonSeed: [11, "Sprout", "Plant a summer crop"],
  fish: [7, "Fish", "Chowder and sonar flares"],
  apple: [11, "Leaf", "Make a combat preserve"],
  fir: [16, "TreePine", "Build a dock or make flasks"],
  essence: [12, "Sparkles", "Shields and lunar bindings"],
  pearl: [45, "Moon", "Upgrade your binding"],
  wardDraught: [35, "Shield", "12 seconds of protection"],
  honey: [16, "Utensils", "Winter tea and sonar flares"],
  lilySeed: [18, "Sprout", "Grow moon lilies"],
  sonarFlare: [34, "Waves", "90 seconds of improved fishing"],
  scale: [15, "Gem", "Collect or sell at market"]
};
var specialties = { rime: "berrySeed", cinder: "pepperSeed", falls: "peaSeed", solar: "pumpkinSeed", orbit: "lilySeed" };
var sealGifts = { rime: "stored_brazier", cinder: "stored_banner", falls: "stored_sprinkler", solar: "stored_arch", orbit: "stored_dock" };
var souvenirs = { rime: "Ivory", cinder: "Obsidian", falls: "Jade", solar: "Gilded", orbit: "Astral" };
var emblems = ["phial", "hammer", "bud", "ladle", "gear", "quill", "spindle", "lens"];
var hues = ["#53b797", "#cb6459", "#90b858", "#cd8154", "#61a6ca", "#8367bc", "#c95b8a", "#dba24c"];
var specials = { berrySeed: 13, pepperSeed: 8, peaSeed: 6, pumpkinSeed: 13, lilySeed: 18 };
function address(port, index2, entry, isle) {
  const [name, keeper, quest, line2, a, b, need] = entry;
  const [role, icon, left, right, first, second, order2, hint] = trades[index2];
  const id = "atelier-" + port + "-" + index2, foot = frontierSolids[port][index2];
  const door = { id, name, action: "enter", x: foot.x, z: foot.z + foot.d / 2 + 0.92, range: 1.78 };
  const target = (slot, title, x, z, npc = false) => ({ action: "frontier", id: id + "-" + slot, name: title, x, z, range: npc ? 2.48 : 1.88, npc, slot });
  const side = (index2 + isle) % 2 ? 1 : -1, shift = (isle - 2) * 0.4;
  const resident = target("keeper", keeper, shift, -1.45, true);
  const stations3 = {
    a: target("a", left, side * (3.62 + shift * 0.4), -1.5 + index2 % 4 * 0.74),
    b: target("b", right, -side * (3.62 - shift * 0.4), 1.31 - index2 % 4 * 0.8)
  };
  for (const q of Object.values(stations3)) {
    q.center = q.x;
    q.x -= Math.sign(q.x) * 0.72;
  }
  const stock2 = [first, second, specialties[port] === second ? "roseSeed" : specialties[port]];
  return {
    port,
    index: index2,
    id,
    name,
    keeper,
    resident,
    stations: stations3,
    role,
    icon,
    quest,
    line: line2,
    verbs: { a, b },
    order: order2,
    need,
    stock: stock2,
    seal: souvenirs[port] + " " + emblems[index2],
    hue: hues[index2],
    door,
    foot,
    stash: [1, 1, 0, 0, 1, 1, 0, 1][index2] ? "b" : "a",
    hint,
    loot: ["potion", "ore", "roseSeed", "honey", "essence", "pearl", "fir", "sonarFlare"][index2],
    scenery: [
      ["counter", shift, -1.72, 2.24, 0.64],
      ["keeper", shift, -2.48, 0.73, 0.8],
      ...Object.values(stations3).map((q) => [q.name, q.center, q.z, 1.6, 1.5]),
      ["cabinet", 3.62, -3.95, 2.61, 0.72],
      ["cabinet", -3.62, -3.95, 2.61, 0.72]
    ]
  };
}
var districtsByPort = Object.fromEntries(Object.entries(streets2).map(([port, rows], isle) => [port, rows.map((row, i) => address(port, i, row, isle))]));
var ateliers = Object.fromEntries(Object.values(districtsByPort).flat().map((h) => [h.id, h]));
var atelier = (id) => Object.hasOwn(ateliers, id) ? ateliers[id] : null;
var indoorPoints = (h) => [
  { x: 0, z: 4, action: "exit", name: "Leave " + h.name, range: 1.8, id: "out" },
  h.resident,
  ...Object.values(h.stations)
];
var phase = (p, h) => p.frontier?.[h.port]?.shops?.[h.index] || 0;
var progressInTown = (p, port) => districtsByPort[port].filter((h) => phase(p, h) >= 3).length;
var sealCount = (p, port) => districtsByPort[port].filter((h) => phase(p, h) === 4).length;
function offers(p, h) {
  const complete = phase(p, h) >= 3, receipt = p.frontier[h.port].receipt;
  return h.stock.map((key2, i) => {
    const [price, sym, use] = wares[key2] || [specials[key2], "Sprout", "Local seed for the home garden"];
    const cost2 = complete ? Math.ceil(price * 0.8) : price;
    return { key: key2, cost: cost2, sym, use, item: "buy-" + i + "-" + receipt + "-" + cost2 };
  });
}
function atelierAct(w, p, msg, ctx) {
  const h = atelier(p.zone);
  if (!h || p.duel || p.arena || p.travel || !(p.hp > 0)) return;
  const q = indoorPoints(h).find((q2) => q2.action === "frontier" && q2.id === msg.id);
  if (!q || !(Math.hypot(p.x - q.x, p.z - q.z) <= q.range + 0.12 || inEarshot(p, q))) return "Step closer first.";
  const stage = phase(p, h), slot = q.slot;
  const advance4 = (type, text) => {
    p.frontier[h.port].shops[h.index] = stage + 1;
    w.rewardCheckpoint = true;
    ctx.emit?.({ type, who: p.id, to: p.id, zone: p.zone, x: q.x, z: q.z });
    return text;
  };
  if (q.npc) {
    if (!stage && msg.item === "begin") return advance4("talk", h.quest + " \xB7 " + h.verbs[h.order[0]]);
    const offer2 = offers(p, h).find((o) => o.item === msg.item);
    if (!offer2) return;
    const { key: key2, cost: cost2 } = offer2;
    if (!(p.inv.crystal >= cost2) || (p.inv[key2] || 0) >= 1e9) return "Check your pack and crystals.";
    if (p.frontier[h.port].receipt === Number.MAX_SAFE_INTEGER) return;
    p.frontier[h.port].receipt++;
    p.inv.crystal -= cost2;
    p.inv[key2] = (p.inv[key2] || 0) + 1;
    ctx.progress?.(p, "buy", key2);
    w.rewardCheckpoint = true;
    ctx.emit?.({ type: "ui", to: p.id, who: p.id, zone: p.zone, x: q.x, z: q.z });
    return h.name + " \xB7 Purchase packed \xB7 \u2212" + cost2 + " crystals";
  }
  if (stage === 3 && msg.item === "search") {
    if (slot !== h.stash) return "No luck here. " + h.hint;
    const gift = sealCount(p, h.port) === 7 ? sealGifts[h.port] : null;
    if ((p.inv[h.loot] || 0) >= 1e9 || gift && (p.inv[gift] || 0) >= 1e9 || p.inv.crystal > 1e9 - 5) return "Make room in your pack first.";
    if (gift) p.inv[gift] = (p.inv[gift] || 0) + 1;
    p.inv[h.loot] = (p.inv[h.loot] || 0) + 1;
    p.inv.crystal += 5;
    return advance4("chest", h.seal + " \xB7 +5 crystals \xB7 " + (gift ? "Home gift unlocked" : "Secret found"));
  }
  if (stage !== 1 && stage !== 2 || slot !== h.order[stage - 1] || msg.item !== "work-" + stage) return;
  if (stage === 1) {
    if (h.need) {
      if (!(p.inv[h.need] >= 1)) return "Collect the missing ingredient first.";
      p.inv[h.need]--;
    }
    return advance4("gather", h.verbs[h.order[1]] + " \xB7 " + h.stations[h.order[1]].name);
  }
  if (p.inv.crystal > 1e9 - (h.need ? 16 : 9)) return "Make room in your wallet.";
  p.inv.crystal += h.need ? 16 : 9;
  p.xp += h.index < 4 ? 12 : 20;
  ctx.progress?.(p, "quest", h.id);
  return advance4("quest", h.quest + " complete \xB7 Trade discount earned");
}

// src/outer-isles.js
var outports = {
  rime: {
    r: 15,
    name: "Rimegate",
    route: "K",
    rating: 3,
    x: -251,
    z: -94,
    icon: "Snowflake",
    hue: "#619dc4",
    description: "Follow the lanterns across the glacier and find the missing bell notes.",
    boss: "rimelord",
    guardian: "Skadi \xB7 Glacier Tusk",
    relic: "ivoryChime",
    title: "Ivory chime",
    power: "Gain a healing tonic every 8 enemy defeats.",
    tactic: "Step out of the ice lanes and dodge the tusk sweep.",
    drops: { crystal: 42, shard: 2, potion: 3, ore: 3 },
    prizes: ["Ice bead", "Glacier horn", "Carved ice key", "Northern coronet", "Voice of the Aurora"]
  },
  cinder: {
    r: 15,
    name: "Cinder Maw",
    route: "L",
    rating: 4,
    x: 249,
    z: -67,
    icon: "Flame",
    hue: "#ac5755",
    description: "Cross the black glass shore and stand against the volcano\u2019s guardian.",
    boss: "cinderlord",
    guardian: "Varka \xB7 Magma Claw",
    relic: "magmaCore",
    title: "Magma core",
    power: "Open any guardian chest for two extra fire flasks.",
    tactic: "Sidestep fiery volleys and move behind the pincers.",
    drops: { crystal: 49, shard: 3, bomb: 4, ore: 5 },
    prizes: ["Ember tile", "Scoria hook", "Varka\u2019s stinger", "Obsidian mantle", "Crown of the Caldera"]
  },
  falls: {
    r: 17,
    name: "Jade Falls",
    route: "M",
    rating: 2,
    x: -178,
    z: 143,
    icon: "Waves",
    hue: "#299783",
    description: "Search the riverside village and the bamboo groves beneath the falls.",
    boss: "fallslord",
    guardian: "Nalu \xB7 Rainwing",
    relic: "jadeWing",
    title: "Rainwing pin",
    power: "Receive one extra pearl on every perfect reel at sea.",
    tactic: "Keep clear of the dive line. Slip between feather strikes.",
    drops: { crystal: 37, shard: 2, pearl: 3, honey: 3 },
    prizes: ["River reed", "Bamboo chime", "Mist plumage", "Cascade fan", "Jade Wings of Rain"]
  },
  solar: {
    r: 17,
    name: "Sunken Court",
    route: "N",
    rating: 4,
    x: 183,
    z: 151,
    icon: "Sun",
    hue: "#ad844a",
    description: "Trace the lost court through gilded ruins and face its royal guard.",
    boss: "solarlord",
    guardian: "Aurex \xB7 Gilded Cobra",
    relic: "solarCoin",
    title: "Sun sovereign",
    power: "Collect ten extra crystals from every guardian chest.",
    tactic: "Dodge the fangs and leave the sunburst circles.",
    drops: { crystal: 60, shard: 3, pearl: 2, scale: 4 },
    prizes: ["Sun token", "Palace seal", "Hood of gold", "The regent\u2019s mirror", "Last Sun of Aurex"]
  },
  orbit: {
    r: 13,
    name: "Starwatch",
    route: "O",
    rating: 4,
    x: 0,
    z: 164,
    icon: "Moon",
    hue: "#7863aa",
    description: "Visit the observatory and walk beneath the rings of the Star Engine.",
    boss: "orbitlord",
    guardian: "Vesper \xB7 Star Engine",
    relic: "orbitLens",
    title: "Vesper\u2019s prism",
    power: "Gain two extra raid dust from every guardian chest.",
    tactic: "Follow the gaps between rotating beams. Keep moving when the comets fall.",
    drops: { crystal: 54, shard: 4, essence: 6 },
    prizes: ["Night mote", "Star chart", "Orbital key", "Moonlit armillary", "Heart of the Firmament"]
  }
};
var outerRewards = Object.fromEntries(Object.entries(outports).map(([id, d]) => [id, { ...d, name: d.guardian }]));
var unlockedTier = (p, port) => Math.min(5, Math.max(1, Number.isInteger(p.caveTiers?.[port]) ? p.caveTiers[port] : 1));

// src/data/lore/quests.json
var quests_default = [
  {
    id: "moon",
    npc: "mira",
    faction: "harbor",
    title: "The little white moon",
    story: "Mira left a packet of turnips in the cottage. The roundest one will be the model for a new beacon.",
    finish: "One perfect little moon. Take these seeds and come by for tea.",
    reward: {
      crystal: 8,
      carrotSeed: 3
    },
    steps: [
      {
        event: "plant:turnip",
        label: "Plant a pearl turnip in the garden",
        goal: 1
      },
      {
        event: "harvest:turnip",
        label: "Harvest a pearl turnip",
        goal: 1
      }
    ]
  },
  {
    id: "dew",
    npc: "pipkin",
    faction: "harbor",
    title: "A crooked row",
    story: "Pipkin bets you can coax a bright orange sunrise out of the mud.",
    finish: "Excellent. The snails will never guess which way to turn.",
    reward: {
      crystal: 9,
      peaSeed: 2
    },
    steps: [
      {
        event: "plant:carrot",
        label: "Plant a sun carrot",
        goal: 1
      },
      {
        event: "water:*",
        label: "Water a growing bed or use the well",
        goal: 1
      },
      {
        event: "harvest:carrot",
        label: "Pick a sun carrot",
        goal: 1
      }
    ]
  },
  {
    id: "post",
    npc: "finch",
    faction: "ember",
    title: "A message in a bottle",
    story: "Finch dropped a note overboard. He suspects a fish has taken possession.",
    finish: "Aha, the beacon plans! They were stuck inside my bait tin.",
    reward: {
      crystal: 10,
      pearl: 1
    },
    steps: [
      {
        event: "fish:*",
        label: "Catch a fish at Fisher\u2019s pier",
        goal: 1
      },
      {
        event: "enter:inn",
        label: "Take the ferry news to the Gilded Gull",
        goal: 1
      }
    ]
  },
  {
    id: "pink",
    npc: "rosie",
    faction: "frost",
    title: "Postmarked in pink",
    story: "Rosie needs wax to seal the beacon plans and a little jam to persuade the post gull.",
    finish: "Whatever you do, don\u2019t let that bird taste the rest of the jar.",
    reward: {
      crystal: 12,
      roseSeed: 2
    },
    steps: [
      {
        event: "gather:orchard",
        label: "Pick apples in the grove",
        goal: 1
      },
      {
        event: "gather:wild",
        label: "Gather wild berries",
        goal: 1
      },
      {
        event: "craft:jam",
        label: "Make blush preserve",
        goal: 1
      }
    ]
  },
  {
    id: "supper",
    npc: "clove",
    faction: "frost",
    title: "Supper for the shore",
    story: "No sailor should go to sea hungry. Clove has a good feeling about your cooking.",
    finish: "There\u2019s a chair for you at the long table now.",
    reward: {
      crystal: 14,
      fish: 2
    },
    steps: [
      {
        event: "fish:*",
        label: "Catch a fish",
        goal: 1
      },
      {
        event: "harvest:turnip",
        label: "Harvest a turnip",
        goal: 1
      },
      {
        event: "craft:soup",
        label: "Cook lighthouse chowder",
        goal: 1
      }
    ]
  },
  {
    id: "mold",
    npc: "flint",
    faction: "ember",
    title: "A crooked handle",
    story: "An old smith knows a carrot makes the perfect mold for a shipwright\u2019s grip.",
    finish: "Hold it up. See the little bell stamped on the handle?",
    reward: {
      crystal: 12,
      ore: 2
    },
    steps: [
      {
        event: "enter:forge",
        label: "Visit Flint\u2019s Forge",
        goal: 1
      },
      {
        event: "gather:ore",
        label: "Mine the Lumen vein",
        goal: 1
      },
      {
        event: "craft:copper",
        label: "Fit a copper binding",
        goal: 1
      }
    ]
  },
  {
    id: "light",
    npc: "mira",
    faction: "harbor",
    title: "A light in every window",
    story: "The ferry captain steers for the first warm glow in a cottage window.",
    finish: "Look! Every boat in the bay is answering.",
    reward: {
      crystal: 16,
      lilySeed: 3
    },
    steps: [
      {
        event: "gather:fir",
        label: "Gather a silver fir tip",
        goal: 1
      },
      {
        event: "craft:lantern",
        label: "Build a moth lantern",
        goal: 1
      },
      {
        event: "decorate:lantern",
        label: "Hang it in Honeybell Cottage",
        goal: 1
      }
    ]
  },
  {
    id: "sugar",
    npc: "pipkin",
    faction: "harbor",
    title: "Sugar in the seams",
    story: "The seed cart takes the ferry tomorrow. Pipkin worries the crew will forget to eat.",
    finish: "They saved me one pea. I\u2019ll plant it at the end of the pier.",
    reward: {
      crystal: 12,
      tomatoSeed: 3
    },
    steps: [
      {
        event: "harvest:pea",
        label: "Pick a sugar pea",
        goal: 1
      },
      {
        event: "gift:pipkin",
        label: "Give Pipkin a sugar pea",
        goal: 1
      },
      {
        event: "sail:ember",
        label: "Sail route A to Emberblast",
        goal: 1
      }
    ]
  },
  {
    id: "trade",
    npc: "lark",
    faction: "harbor",
    title: "A seat at the table",
    story: "Lark measures a town by the number of hands passing one basket along.",
    finish: "The council voted. Your seat has the best view of the ducks.",
    reward: {
      crystal: 13,
      pepperSeed: 3
    },
    steps: [
      {
        event: "enter:market",
        label: "Visit the Crystal Market",
        goal: 1
      },
      {
        event: "sell:*",
        label: "Sell something at market",
        goal: 1
      },
      {
        event: "gift:lark",
        label: "Give Lark a pearl turnip",
        goal: 1
      }
    ]
  },
  {
    id: "crew",
    npc: "finch",
    faction: "ember",
    title: "Three white nails",
    story: "The powder guild marks every safe doorstep. Finch\u2019s brother never came back from the last survey.",
    finish: "He left three nails on our old door. That\u2019s enough for me.",
    reward: {
      crystal: 18,
      bomb: 2
    },
    steps: [
      {
        event: "craft:potion",
        label: "Brew a healing tonic",
        goal: 1
      },
      {
        event: "sail:ember",
        label: "Board route A",
        goal: 1
      },
      {
        event: "kill:brawler",
        label: "Defeat a Citadel brawler",
        goal: 1
      }
    ]
  },
  {
    id: "fuse",
    npc: "flint",
    faction: "ember",
    title: "The silent minute",
    story: "For one minute each day the city listens for calls inside the rubble. Clear the powder stores first.",
    finish: "I heard a hammer tapping back. Send a boat.",
    reward: {
      crystal: 20,
      ore: 3
    },
    steps: [
      {
        event: "gather:fir",
        label: "Gather fir tips",
        goal: 1
      },
      {
        event: "craft:bomb",
        label: "Pack a fire flask",
        goal: 1
      },
      {
        event: "explode:*",
        label: "Detonate explosive structures",
        goal: 3
      }
    ]
  },
  {
    id: "roof",
    npc: "finch",
    faction: "ember",
    title: "A gull\u2019s-eye view",
    story: "Finch needs the rooftops cleared before the post gull can reach his brother.",
    finish: "The gull brought a return address. I\u2019m going to write tonight.",
    reward: {
      crystal: 20,
      potion: 2
    },
    steps: [
      {
        event: "fish:*",
        label: "Catch fish for the post gull",
        goal: 2
      },
      {
        event: "kill:archer",
        label: "Defeat a rooftop archer",
        goal: 1
      },
      {
        event: "sail:harbor",
        label: "Return by ferry",
        goal: 1
      }
    ]
  },
  {
    id: "baker",
    npc: "clove",
    faction: "frost",
    title: "The flour brigade",
    story: "Clove\u2019s oven once fed a whole powder crew. Its fire is just the right heat for breaking a siege.",
    finish: "I named the new loaf after you. Hard crust, good heart.",
    reward: {
      crystal: 22,
      essence: 3
    },
    steps: [
      {
        event: "harvest:tomato",
        label: "Pick a lantern tomato",
        goal: 1
      },
      {
        event: "craft:skewer",
        label: "Grill a dockside skewer",
        goal: 1
      },
      {
        event: "kill:sapper",
        label: "Defeat a demolitionist",
        goal: 1
      }
    ]
  },
  {
    id: "iron",
    npc: "flint",
    faction: "ember",
    title: "A blackbird in the furnace",
    story: "The iron guardian carries the foundry on its back. Flint wants the old work whistle back.",
    finish: "That whistle means the shift is over. Go home and put your feet up.",
    reward: {
      crystal: 28,
      shard: 1
    },
    steps: [
      {
        event: "kill:colossus",
        label: "Defeat the siege colossus",
        goal: 1
      },
      {
        event: "harvest:sunflower",
        label: "Harvest a bell sunflower",
        goal: 1
      },
      {
        event: "enter:forge",
        label: "Visit the forge",
        goal: 1
      }
    ]
  },
  {
    id: "tide",
    npc: "pearl",
    faction: "caldera",
    title: "The color of the tide",
    story: "Pearl can bend a beam of moonlight around a corner with a little silver and a drop of patience.",
    finish: "Hold still. There\u2019s a second lighthouse in your eye.",
    reward: {
      crystal: 19,
      pearl: 2
    },
    steps: [
      {
        event: "fish:*",
        label: "Land four catches for a moon pearl",
        goal: 4
      },
      {
        event: "enter:library",
        label: "Visit Starfall Observatory",
        goal: 1
      },
      {
        event: "sail:caldera",
        label: "Take route B to the Caldera",
        goal: 1
      }
    ]
  },
  {
    id: "prism",
    npc: "ivo",
    faction: "caldera",
    title: "Under the sleeping pines",
    story: "A hairline fracture runs through Ivo\u2019s moon dial. A lily planted at midnight might hold it together.",
    finish: "It keeps moth time now. An hour lasts exactly as long as a dream.",
    reward: {
      crystal: 20,
      berrySeed: 3
    },
    steps: [
      {
        event: "harvest:lily",
        label: "Grow a moon lily",
        goal: 1
      },
      {
        event: "gift:ivo",
        label: "Give Ivo the lily",
        goal: 1
      },
      {
        event: "sail:caldera",
        label: "Visit the Caldera",
        goal: 1
      }
    ]
  },
  {
    id: "echo",
    npc: "pearl",
    faction: "caldera",
    title: "What the mountain heard",
    story: "A voice calls from inside the rock every time the wardens ring their bell. Bring it a gentler sound.",
    finish: "Listen. There\u2019s a little space between the notes now.",
    reward: {
      crystal: 24,
      lilySeed: 2
    },
    steps: [
      {
        event: "sail:caldera",
        label: "Reach the Ruinlands",
        goal: 1
      },
      {
        event: "craft:lunar",
        label: "Fit a Moonseal binding",
        goal: 1
      },
      {
        event: "craft:chimes",
        label: "Make porch chimes",
        goal: 1
      }
    ]
  },
  {
    id: "plume",
    npc: "ivo",
    faction: "caldera",
    title: "A feather for the atlas",
    story: "A blank patch in the atlas moves every time the winged guardian climbs into the clouds.",
    finish: "The map has settled. I\u2019ll draw a tiny garden where the clouds were.",
    reward: {
      crystal: 32,
      pearl: 2
    },
    steps: [
      {
        event: "kill:wyvern",
        label: "Defeat the crystal-wing flyer",
        goal: 1
      },
      {
        event: "harvest:orchid",
        label: "Pick a moon orchid",
        goal: 1
      },
      {
        event: "enter:library",
        label: "Return to the observatory",
        goal: 1
      }
    ]
  },
  {
    id: "quake",
    npc: "pearl",
    faction: "caldera",
    title: "The last aftershock",
    story: "The beacon lens is sliding out of its frame. Stop the tremors before they reach the shore.",
    finish: "The glass is steady. I can see all the way to Snowbell Reach.",
    reward: {
      crystal: 32,
      ore: 4
    },
    steps: [
      {
        event: "kill:breaker",
        label: "Defeat the Caldera demolisher",
        goal: 1
      },
      {
        event: "harvest:starfruit",
        label: "Harvest sunbird starfruit",
        goal: 1
      },
      {
        event: "enter:manor",
        label: "Report at Stonewake Manor",
        goal: 1
      }
    ]
  },
  {
    id: "snow",
    npc: "rosie",
    faction: "frost",
    title: "First tracks",
    story: "The winter patrol follows ribbons tied to firs. Rosie has more ribbon than firs this year.",
    finish: "Every lost child knows to follow a pink ribbon home.",
    reward: {
      crystal: 16,
      berrySeed: 2
    },
    steps: [
      {
        event: "gather:fir",
        label: "Collect fir tips twice",
        goal: 2
      },
      {
        event: "sail:frost",
        label: "Take route C to Frostpine",
        goal: 1
      },
      {
        event: "kill:wolf",
        label: "Defeat a snow wolf",
        goal: 1
      }
    ]
  },
  {
    id: "lanterns",
    npc: "clove",
    faction: "frost",
    title: "Ghost lights",
    story: "Someone keeps moving the lanterns along the snow trail. The rangers are getting turned around.",
    finish: "You found the real trail. There\u2019s hot tea at both ends of it.",
    reward: {
      crystal: 21,
      potion: 2
    },
    steps: [
      {
        event: "enter:chalet",
        label: "Visit Hollylight Chalet",
        goal: 1
      },
      {
        event: "craft:potion",
        label: "Brew healing tonics",
        goal: 2
      },
      {
        event: "kill:wisp",
        label: "Dispel a wandering wisp",
        goal: 1
      }
    ]
  },
  {
    id: "freeze",
    npc: "rosie",
    faction: "frost",
    title: "For the hard freeze",
    story: "The last cold spell cracked the apple press. Rosie wants a little warmth in every bottle this time.",
    finish: "That should keep the orchard sweet until spring.",
    reward: {
      crystal: 22,
      fir: 3
    },
    steps: [
      {
        event: "harvest:berry",
        label: "Grow frostberries",
        goal: 1
      },
      {
        event: "craft:tea",
        label: "Steep winter tea",
        goal: 1
      },
      {
        event: "sail:frost",
        label: "Visit Frostpine",
        goal: 1
      }
    ]
  },
  {
    id: "sleigh",
    npc: "clove",
    faction: "frost",
    title: "The missing sleigh",
    story: "A sleigh bell has been ringing all winter. One brave traveler could bring the post back.",
    finish: "There\u2019s a parcel for you. I swear it smells like pine.",
    reward: {
      crystal: 30,
      gift: 1
    },
    steps: [
      {
        event: "kill:yule",
        label: "Defeat the winter guardian",
        goal: 1
      },
      {
        event: "harvest:snowdrop",
        label: "Pick an aurora snowdrop",
        goal: 1
      },
      {
        event: "craft:sprig",
        label: "Make a winter wreath",
        goal: 1
      }
    ]
  },
  {
    id: "candle",
    npc: "mira",
    faction: "harbor",
    title: "One more stocking",
    story: "Mira always hangs one extra stocking for travelers caught in the snow.",
    finish: "It\u2019s embroidered with your name. There\u2019s always room here.",
    reward: {
      crystal: 25,
      gift: 1
    },
    steps: [
      {
        event: "kill:yule",
        label: "Free the winter guardian",
        goal: 1
      },
      {
        event: "enter:chalet",
        label: "Visit the Christmas chalet",
        goal: 1
      },
      {
        event: "decorate:sprig",
        label: "Hang the wreath at home",
        goal: 1
      }
    ]
  },
  {
    id: "crest",
    npc: "flint",
    faction: "ember",
    title: "The Crownfire oath",
    story: "A master binding needs a little of everything the sea has given us.",
    finish: "A good blade should last long enough to become an heirloom.",
    reward: {
      crystal: 36,
      bomb: 3
    },
    steps: [
      {
        event: "kill:colossus",
        label: "Overcome the Citadel guardian",
        goal: 1
      },
      {
        event: "kill:wyvern",
        label: "Bring down the flyer",
        goal: 1
      },
      {
        event: "craft:crown",
        label: "Fit the Crownfire binding",
        goal: 1
      }
    ]
  },
  {
    id: "friction",
    npc: "ivo",
    faction: "caldera",
    title: "A crown for moths",
    story: "A moth court has gathered in the orchard. It needs a crown light enough to carry on the wind.",
    finish: "Every evening, a hundred tiny ambassadors will visit your porch.",
    reward: {
      crystal: 40,
      lavenderSeed: 3
    },
    steps: [
      {
        event: "harvest:sunflower",
        label: "Grow a bell sunflower",
        goal: 1
      },
      {
        event: "harvest:orchid",
        label: "Grow a moon orchid",
        goal: 1
      },
      {
        event: "craft:garland",
        label: "Weave a moonlight garland",
        goal: 1
      },
      {
        event: "decorate:garland",
        label: "Hang the garland in your cottage",
        goal: 1
      }
    ]
  },
  {
    id: "water",
    npc: "pipkin",
    faction: "harbor",
    title: "A little more rain",
    story: "Pipkin drew a tiny aqueduct in the dirt with a twig. It could work, given enough shining stone.",
    finish: "Look at those rows. Even the snails are impressed.",
    reward: {
      crystal: 27,
      pumpkinSeed: 3
    },
    steps: [
      {
        event: "kill:colossus",
        label: "Stop the siege colossus",
        goal: 1
      },
      {
        event: "craft:canal",
        label: "Fund irrigation",
        goal: 1
      },
      {
        event: "harvest:*",
        label: "Gather a dozen crops",
        goal: 12
      }
    ]
  },
  {
    id: "tall",
    npc: "rosie",
    faction: "frost",
    title: "The ladder in the orchard",
    story: "A fallen star split the orchard ladder in half. Rosie\u2019s new design could reach the moon.",
    finish: "I can see next spring from up here.",
    reward: {
      crystal: 31,
      apple: 4
    },
    steps: [
      {
        event: "kill:breaker",
        label: "Quiet the tremors",
        goal: 1
      },
      {
        event: "craft:orchard",
        label: "Rebuild the orchard",
        goal: 1
      },
      {
        event: "gather:orchard",
        label: "Gather from the grove",
        goal: 3
      }
    ]
  },
  {
    id: "net",
    npc: "finch",
    faction: "ember",
    title: "A net for stars",
    story: "The night ferry caught a star in its wake. Build a landing where the whole town can come see it.",
    finish: "It was an opal koi. I put it back after everyone made a wish.",
    reward: {
      crystal: 42,
      pearl: 3
    },
    steps: [
      {
        event: "kill:wyvern",
        label: "Clear the sky above the Caldera",
        goal: 1
      },
      {
        event: "craft:pier",
        label: "Extend the fishing pier",
        goal: 1
      },
      {
        event: "fish:*",
        label: "Land six catches",
        goal: 6
      }
    ]
  },
  {
    id: "accord",
    npc: "lark",
    faction: "harbor",
    title: "The fourth signature",
    story: "The sailcloth is ready. There is space beneath the four old seals for one more name.",
    finish: "A lamp for every crossing. A tree for every mine. A place for you at every table.",
    reward: {
      crystal: 100,
      shard: 4,
      gift: 2
    },
    steps: [
      {
        event: "kill:colossus",
        label: "Quiet the Citadel",
        goal: 1
      },
      {
        event: "kill:wyvern",
        label: "Still the sky",
        goal: 1
      },
      {
        event: "kill:breaker",
        label: "Settle the earth",
        goal: 1
      },
      {
        event: "kill:yule",
        label: "Open the winter trail",
        goal: 1
      },
      {
        event: "enter:manor",
        label: "Visit Stonewake Manor",
        goal: 1
      }
    ]
  }
];

// src/voyage.js
var tuning = {
  sailing: { cruise: 15, boost: 10, duration: 4, recharge: 8, tailwind: 4 },
  spinner: { damage: 0.08, floor: 1, wobble: 1.3, grace: 0.95, pull: 6.5, radius: 2.5 },
  combat: { cap: 100, dodge: 28, iframes: 0.32, delay: 0.55, regen: 21, parry: 0.22, heavy: 24, phases: [0.65, 0.3], affixes: ["swift", "armored", "volatile", "regenerating"] },
  loot: { weights: [45, 30, 16, 7.5, 1.5], dry: 10, pity: 1.5, fast: 14, bonus: 0.45, cap: 5 },
  farm: { min: 30, max: 180, offline: 43200, mastery: 5, sprinkler: 5 },
  depth: { ports: ["orchid", "ember", "caldera", "frost", "gale", "lagoon", ...Object.keys(outports)], gate: { x: 4, z: 18 }, tiers: 5 },
  decor: { grid: 1, types: ["sprinkler", "brazier", "arch", "banner", "dock", "trophy"] },
  catalog: ["fish", "creature", "enemy", "trap", "relic", "loot"],
  camera: { Sail: [56, 0.255, 16], Surf: [60, 0.37, 17], Dungeon: [53, 0.36, 12], BossIntro: [59, 0.29, 13], VictoryOrbit: [50, 0.28, 10] }
};
var rarities = ["Common", "Uncommon", "Rare", "Epic", "Mythic"];
var prizes = {
  ...Object.fromEntries(Object.values(outports).map((d) => [d.boss, d.prizes])),
  briar: ["Thornwood", "Roseglass", "Moth silk", "Orchid diadem", "Heart of Spring"],
  admiral: ["Brass ring", "Fuse coil", "Admiral\u2019s seal", "Storm chronometer", "Crown of Thunder"],
  oracle: ["Salt tablet", "Reef bell", "Choir coral", "Abyssal lens", "Voice of the Deep"],
  colossus: ["Iron stud", "Siege stamp", "Marshal\u2019s crest", "Cinder chalice", "Vault Eternal"],
  wyvern: ["Drake tooth", "Prism chip", "Iris plume", "Sunlit pinion", "Wings of Dawn"],
  breaker: ["Basalt core", "Rift iron", "Titan rune", "Faultline idol", "Worldsplitter"],
  yule: ["Pine resin", "Rime thorn", "Winter bell", "Silver antler", "Crown of Solstice"]
};

// src/fleet.js
var guardians = Object.keys(prizes);
var number = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
function record(p) {
  return {
    quests: quests_default.filter((q) => p.claims?.[q.id] === true).length + Object.keys(outports).reduce((n, id) => n + progressInTown(p, id) + Number(p.frontier?.[id]?.open === true) + Number(p.frontier?.[id]?.helped === true), 0),
    bosses: guardians.filter((id) => number(p.bosses?.[id])).length,
    catches: number(p.skills?.fishing),
    wins: number(p.duelStats?.sea),
    watch: Number(p.catalog?.["bell:finale"] === true) + Number(p.catalog?.["bell:lenses"] === true),
    purchased: p.outfitter?.owned
  };
}
var liveries = [
  // id, name, emblem, hull & rigging, sail, luminous highlight, unlock condition
  ["star", "North Star", "Compass", 1078645, 16773326, 7269593],
  ["kitten", "Cat\u2019s Cradle", "Moon", 10242147, 16766919, 16759942],
  ["yule", "Holly Bell", "TreePine", 11937349, 1332803, 16773067],
  ["bloom", "Flower Crown", "Flower2", 11616635, 5780854, 16755926, "quests", 2, "quests"],
  ["pearl", "Moon Pearl", "FishSymbol", 3374554, 13827071, 8697343, "catches", 12, "catches"],
  ["ember", "Emberwing", "Flame", 13781029, 4660009, 16756804, "bosses", 1, "guardian"],
  ["tempest", "Tempest", "Zap", 5133243, 1386822, 8189183, "bosses", 3, "different guardians"],
  ["watch", "Iona\u2019s Watch", "Clock", 1478022, 1648460, 16768131, "watch", 2, "throne & beacon"],
  ["regal", "Sea King", "Trophy", 14918974, 2431302, 16772511, "wins", 2, "sea wins"]
].map(([id, name, symbol, trim, sail2, glow, key2, goal, label2]) => ({ id, name, symbol, trim, sail: sail2, glow, key: key2, goal, label: label2 }));
var dyes = { original: 0, lagoon: 48308, rose: 14960245, iris: 9922286, sun: 15707186, ice: 10280191, jade: 6014054 };
var skinFor = (id) => liveries.find((q) => q.id === id) || liveries[0];
var available = (skin, earned) => !skin.key || earned[skin.key] >= skin.goal;
var hulls = [
  { id: "swift", name: "Swift", kind: "Day sailer", symbol: "Sailboat", detail: "Gilded oars and a single lateen sail." },
  { id: "turtle", name: "Tideback", kind: "Turtle warship", symbol: "Shield", detail: "A scalloped jade shell with twin brass flippers." },
  { id: "catamaran", name: "Mistral", kind: "Catamaran", symbol: "Wind", detail: "Twin wave cutters beneath curved wing sails." },
  { id: "frigate", name: "Bellwether", kind: "Frigate", symbol: "Ship", detail: "Square sails and a lantern-lit stern gallery." }
];
var hullFor = (id) => hulls.find((q) => q.id === id) || hulls[0];
function equipment({ quests, bosses, catches, wins, purchased }) {
  const tier = (n, steps) => steps.filter((limit, i) => n >= limit || wins >= [1, 3, 6][i]).length;
  const bought = (rig) => [3, 2, 1].find((i) => purchased?.[rig + i] === true) || 0;
  return { cannon: Math.max(bought("cannon"), tier(quests, [1, 4, 8]), tier(bosses, [1, 2, 3])), armor: Math.max(bought("armor"), tier(catches, [3, 10, 24])) };
}
function fleetStats(p) {
  const max7 = equipment(record(p)), f = p.fleet || {};
  const level = (k) => Number.isInteger(f[k]) && f[k] >= 0 ? Math.min(max7[k], f[k]) : max7[k];
  return { cannon: level("cannon"), armor: level("armor") };
}
function initFleet(p) {
  const f = p.fleet || {}, skin = skinFor(f.skin), earned = record(p), max7 = equipment(earned);
  p.fleet = { skin: available(skin, earned) ? skin.id : "star", dye: typeof f.dye === "string" && Object.hasOwn(dyes, f.dye) ? f.dye : "original" };
  if (f.hull && hullFor(f.hull) !== hulls[0]) p.fleet.hull = f.hull;
  for (const k of ["cannon", "armor"]) if (Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= max7[k]) p.fleet[k] = f[k];
}
function fleetAct(p, { id, item }) {
  if (p.duel || p.arena) return "Finish your duel before refitting.";
  const f = p.fleet;
  if (id === "hull") {
    const q = hullFor(item);
    if (item !== q.id) return "Unknown ship design.";
    if (q === hulls[0]) delete f.hull;
    else f.hull = q.id;
    return q.name + " \xB7 " + q.kind;
  }
  if (id === "skin") {
    const q = skinFor(item);
    if (q.id !== item || !available(q, record(p))) return "That hull is still locked.";
    f.skin = item;
    return q.name + " equipped";
  }
  if (id === "dye" && typeof item === "string" && Object.hasOwn(dyes, item)) {
    f.dye = item;
    return "Rigging and hull recolored";
  }
  if (id !== "armor" && id !== "cannon") return;
  if (item === "auto") delete f[id];
  else if (typeof item === "string" && /^[0-3]$/.test(item) && +item <= equipment(record(p))[id]) f[id] = +item;
  else return "Earn that upgrade before fitting it.";
  return (id === "armor" ? "Armor plates" : "Deck cannons") + " \xB7 Tier " + fleetStats(p)[id];
}
function fleetView(p) {
  return p.zone === "sea" ? { skin: p.fleet.skin, dye: p.fleet.dye, ...p.fleet.hull ? { hull: p.fleet.hull } : {}, ...fleetStats(p) } : void 0;
}

// src/data/lore/crops.json
var crops_default = {
  turnip: {
    name: "Pearl turnip",
    days: 1,
    color: "#eee3ff",
    buy: 3,
    sell: 8,
    season: 0
  },
  carrot: {
    name: "Sun carrot",
    days: 2,
    color: "#ff934c",
    buy: 5,
    sell: 15,
    season: 0
  },
  pea: {
    name: "Sugar pea",
    days: 2,
    color: "#95dd59",
    buy: 6,
    sell: 17,
    season: 0
  },
  tomato: {
    name: "Lantern tomato",
    days: 2,
    color: "#fd534f",
    buy: 8,
    sell: 20,
    season: 1
  },
  melon: {
    name: "Sailor melon",
    days: 3,
    color: "#5dbd81",
    buy: 11,
    sell: 32,
    season: 1
  },
  pumpkin: {
    name: "Pie pumpkin",
    days: 3,
    color: "#ffb13d",
    buy: 13,
    sell: 37,
    season: 2
  },
  rose: {
    name: "Rose of the wind",
    days: 2,
    color: "#ee6594",
    buy: 10,
    sell: 25,
    season: 2
  },
  berry: {
    name: "Frostberry",
    days: 3,
    color: "#757bff",
    buy: 13,
    sell: 39,
    season: 3
  },
  lily: {
    name: "Moon lily",
    days: 4,
    color: "#9ee9f9",
    buy: 18,
    sell: 54,
    season: 3
  },
  radish: {
    name: "Redcap radish",
    days: 1,
    color: "#f04461",
    buy: 3,
    sell: 8,
    season: 0
  },
  lettuce: {
    name: "Butter lettuce",
    days: 1,
    color: "#b8e355",
    buy: 4,
    sell: 10,
    season: 0
  },
  corn: {
    name: "Goldfinch corn",
    days: 2,
    color: "#ffdd59",
    buy: 7,
    sell: 18,
    season: 1
  },
  pepper: {
    name: "Ember pepper",
    days: 2,
    color: "#ed4136",
    buy: 8,
    sell: 23,
    season: 1
  },
  beet: {
    name: "Inkheart beet",
    days: 2,
    color: "#b32e63",
    buy: 8,
    sell: 23,
    season: 2
  },
  squash: {
    name: "Honey squash",
    days: 3,
    color: "#ffca4f",
    buy: 11,
    sell: 34,
    season: 2
  },
  cabbage: {
    name: "Violet cabbage",
    days: 2,
    color: "#ad78db",
    buy: 9,
    sell: 24,
    season: 3
  },
  leek: {
    name: "Ribbon leek",
    days: 1,
    color: "#9ddb82",
    buy: 5,
    sell: 12,
    season: 3
  },
  strawberry: {
    name: "Wildheart strawberry",
    days: 2,
    color: "#ff4666",
    buy: 8,
    sell: 21,
    season: 0
  },
  sunflower: {
    name: "Bell sunflower",
    days: 2,
    color: "#ffbf21",
    buy: 12,
    sell: 30,
    season: 1
  },
  lavender: {
    name: "Dream lavender",
    days: 2,
    color: "#b499ff",
    buy: 12,
    sell: 30,
    season: 0
  },
  pineapple: {
    name: "Crown pineapple",
    days: 3,
    color: "#f8bc45",
    buy: 16,
    sell: 48,
    season: 1
  },
  orchid: {
    name: "Moon orchid",
    days: 4,
    color: "#fc89cd",
    buy: 20,
    sell: 62,
    season: 2
  },
  starfruit: {
    name: "Sunbird starfruit",
    days: 4,
    color: "#ffda53",
    buy: 20,
    sell: 64,
    season: 2
  },
  snowdrop: {
    name: "Aurora snowdrop",
    days: 3,
    color: "#f6fffd",
    buy: 17,
    sell: 51,
    season: 3
  }
};

// src/merchandise.js
var shops = {
  cloth: ["Tailor", "Shirt", "Garden uniforms", "Saltwind sails", "Midnight brocade"],
  plate: ["Armorer", "Shield", "Quay patrol", "Glacier guard", "Sun court"],
  arms: ["Weaponsmith", "Swords", "Forge stamps", "Icelight edges", "Astral crests"],
  farm: ["Seed exchange", "Wheat", "Early crops", "Kitchen garden", "Long harvest"],
  navy: ["Skiff works", "Sailboat", "Harbor class", "Ocean class", "Flagship class"],
  builder: ["Builders\u2019 yard", "Hammer", "Willow lumber", "Glassworks", "Estate pieces"],
  angler: ["Tackle house", "Fish", "Fishmongers", "Open water", "Tournament pins"],
  elixir: ["Apothecary", "FlaskConical", "First aid", "Powder room", "Ritual kits"],
  gems: ["Lapidary", "Gem", "Cut stones", "Royal stones", "Starlight hearts"],
  colors: ["Heraldry", "Flag", "Trade guilds", "Seasonal orders", "Royal standards"]
};
var stock = /* @__PURE__ */ Object.create(null);
var add = (shop, line2, id, name, price, detail, fields2 = {}) => {
  stock[id] = { shop, line: line2, id, name, price, detail, icon: shops[shop][1], ...fields2 };
};
var collections = [
  ["Hearth", "#2c968a", "#a7ffd8", ["Orchard mantle", "Copper watch", "Quayside edge", "Dewdrop", "Ferry seal"]],
  ["Aurora", "#4160bd", "#baf5ff", ["Navigator\u2019s coat", "Tusk guard", "Frostbrand", "Polar sapphire", "Ice pennant"]],
  ["Eclipse", "#803f9d", "#ffdb8d", ["Astronomer\u2019s cape", "Corona plate", "Nova sigil", "Solstice heart", "Nine stars"]]
];
var alt = [
  ["Rosewood", "#ae3955", "#ffbcbd", ["Cherry blossom", "Rosethorn mail", "Briar edge", "Rose opal", "Garden seal"]],
  ["Osprey", "#295178", "#73e7fe", ["Pilot\u2019s uniform", "Breaker mail", "Stormglass", "Deepwater eye", "Tide ensign"]],
  ["Regent", "#994643", "#ffedab", ["Imperial velvet", "Palace cuirass", "Lightbringer", "Crownfire", "Sun standard"]]
];
var styles = ["cloth", "plate", "arms", "gems", "colors"];
for (const [line2, family] of [collections, alt].entries()) {
  for (const [tier, [series, base, trim, names2]] of family.entries()) {
    const rank2 = tier + 1;
    const descriptions = [
      "+" + rank2 * 4 + "% garden growth in the harbor.",
      "Receive " + rank2 * 2 + "% less monster damage.",
      "Deal " + rank2 * 2 + "% more weapon damage to monsters.",
      "Healing tonics restore " + (40 + rank2 * 4) + " HP.",
      "A heraldic sash in " + series + " colors. Cosmetic."
    ];
    names2.forEach((name, i) => {
      const shop = styles[i];
      const level = tier === 0 ? 1 : tier === 1 ? 3 : 6;
      const gate = shop === "cloth" ? ["gardening", [0, 8, 28][tier], "harvests"] : shop === "colors" ? ["quests", [0, 3, 12][tier], "quests"] : shop === "gems" ? ["crafting", [0, 4, 12][tier], "crafts"] : ["level", level, "level"];
      add(shop, rank2, shop + rank2 + (line2 ? "b" : "a"), name, [28, 138, 480][tier] + [0, 14, 16, 8, 22][i] + line2 * 7, descriptions[i], {
        slot: shop,
        base,
        trim,
        series,
        gate
      });
    });
  }
}
for (let i = 1; i <= 3; i++) {
  const grade = ["Bronze", "Silver", "Starsteel"][i - 1];
  add("navy", i, "armor" + i, grade + " plates", [45, 125, 330][i - 1], 100 + 10 * i + " hull \xB7 also earn with " + [3, 10, 24][i - 1] + " catches.", { rig: "armor", icon: "Shield" });
  add("navy", i, "cannon" + i, grade + " cannons", [60, 150, 370][i - 1], 25 + 3 * i + " shot \xB7 also earn with " + [1, 4, 8][i - 1] + " quests.", { rig: "cannon", icon: "Bomb" });
}
for (const [k, c] of Object.entries(crops_default)) {
  if (["sunflower", "orchid", "starfruit", "snowdrop"].includes(k)) continue;
  const line2 = Math.min(3, c.days);
  add("farm", line2, "seeds" + k, c.name + " \xD7 4", c.buy * 4, c.days + " day crop \xB7 sell each for " + c.sell + " crystals.", {
    produce: k,
    goods: { [k + "Seed"]: 4 }
  });
}
for (const [line2, id, name, price, detail, goods2, icon] of [
  [1, "boards", "Mill offcuts", 12, "Timber \xD7 6 \xB7 enough for two planters.", { timber: 6 }, "TreePine"],
  [1, "rivet", "Shipbreaker\u2019s bin", 16, "Scrap \xD7 4 for the foundry and watchtower.", { scrap: 4 }, "Hammer"],
  [1, "mine", "Miners\u2019 pack", 32, "Gold ore \xD7 3 for bindings and machinery.", { ore: 3 }, "Pickaxe"],
  [2, "prism", "Prism panes", 48, "Prismglass \xD7 3 for Willowstead.", { prismglass: 3 }, "Gem"],
  [2, "silk", "Loom spool", 42, "Sea silk \xD7 3 from the tidal looms.", { seaSilk: 3 }, "Wind"],
  [2, "pearlbox", "Tide coffer", 44, "Tide pearls \xD7 2 from the deep.", { tidePearl: 2 }, "Waves"],
  [2, "cloud", "Cloud bouquet", 48, "Cloud blooms \xD7 2 from the mist gardens.", { cloudBloom: 2 }, "Flower2"],
  [3, "canal", "Rainwheel", 36, "Ready to place \xB7 waters nearby garden beds.", { stored_sprinkler: 1 }, "CloudRain"],
  [3, "archway", "Wildrose arch", 60, "Ready to place \xB7 a flowering gateway.", { stored_arch: 1 }, "Flower2"],
  [3, "dockkit", "Angler\u2019s dock", 62, "Ready to place \xB7 fits waterfront pads.", { stored_dock: 1 }, "Anchor"],
  [3, "flamepit", "Starfire brazier", 38, "Ready to place \xB7 a blue flame hearth.", { stored_brazier: 1 }, "Flame"]
]) add("builder", line2, id, name, price, detail, { goods: goods2, icon });
for (const [line2, id, name, price, detail, goods2, icon] of [
  [1, "fresh", "Fresh catch", 22, "River fish \xD7 3 \xB7 cook chowder or make sonar.", { fish: 3 }, "FishSymbol"],
  [1, "moons", "Pearl purse", 125, "Moon pearl \xD7 2 \xB7 use in a Moonseal binding.", { pearl: 2 }, "Moon"],
  [2, "echo", "Echo tube", 44, "Sonar flare \xD7 2 \xB7 improve sea catches for 90s each.", { sonarFlare: 2 }, "Waves"],
  [2, "bait", "Ocean crossing", 55, "Sonar, two tonics and a trail meal.", { sonarFlare: 1, potion: 2, meals: 1 }, "Ship"]
]) add("angler", line2, id, name, price, detail, { goods: goods2, icon });
for (const [i, name] of ["Bellfin brooch", "Marlin clasp", "Eclipse pin"].entries()) {
  add("angler", 3, "pin" + i, name, [36, 165, 420][i], "Earn " + (i + 1) + " extra crystals on each perfect reel.", {
    slot: "angler",
    base: ["#2c7277", "#4357b6", "#923973"][i],
    trim: ["#8dffe2", "#b1e3ff", "#ffd8a2"][i],
    series: "Tide",
    power: i + 1,
    gate: ["fishing", [2, 12, 30][i], "catches"]
  });
}
for (const [line2, id, name, price, detail, goods2, icon] of [
  [1, "tonics", "Herbalist\u2019s belt", 34, "Healing tonic \xD7 3 \xB7 use in combat.", { potion: 3 }, "FlaskConical"],
  [1, "rations", "Willow provisions", 28, "Trail meals \xD7 2 \xB7 share at the village board.", { meals: 2 }, "Utensils"],
  [2, "flasks", "Powder satchel", 38, "Fire flask \xD7 4 \xB7 ignite foes and powder stores.", { bomb: 4 }, "Bomb"],
  [2, "expedition", "Expedition crate", 78, "Four tonics and four fire flasks.", { potion: 4, bomb: 4 }, "Package"],
  [3, "tonicward", "Pearl ward", 23, "12s shield \xB7 activate in the workshop.", { wardDraught: 1 }, "ShieldCheck"],
  [3, "attune", "Attunement kit", 105, "+10% damage against monsters for 3 minutes.", { attunement: 1 }, "Zap"]
]) add("elixir", line2, id, name, price, detail, { goods: goods2, icon });
var gearSlots = [...styles, "angler"];
var wears = (p, slot) => stock[p.attire?.[slot]];
var shopSafe = (p) => p.hp > 0 && !p.duel && !p.arena && !p.travel && !p.harborFight && (["harbor", "market", "home", "forge", "settlement", "manor", "chalet", "inn", "library"].includes(p.zone) || p.zone?.startsWith("atelier-"));
var shopSerial = (p) => p.outfitter?.serial ?? 0;
function outfitBonus(p, stat2) {
  if (!p.attire || p.duel || p.arena) return 1;
  if (stat2 === "damage") return 1 + (wears(p, "arms")?.line || 0) * 0.02;
  if (stat2 === "defense") return 1 - (wears(p, "plate")?.line || 0) * 0.02;
  if (stat2 === "tonic") return 1 + (wears(p, "gems")?.line || 0) * 0.1;
  if (stat2 === "growth") return 1 + (wears(p, "cloth")?.line || 0) * 0.04;
  return 1;
}
function fitAttire(p) {
  const worn = {};
  for (const slot of gearSlots) {
    const id = p.attire?.[slot];
    if (typeof id === "string" && stock[id]?.slot === slot && p.outfitter?.owned?.[id] === true) worn[slot] = id;
  }
  if (Object.keys(worn).length) p.attire = worn;
  else delete p.attire;
}
function offer(p, q) {
  const owned = !!q.slot && p.outfitter?.owned?.[q.id] === true;
  const equipped = owned && p.attire?.[q.slot] === q.id;
  if (owned) return { owned, equipped, action: equipped ? "remove" : "wear", lock: shopSafe(p) ? "" : "Return to town" };
  if (q.rig) {
    const tier = equipment(record(p))[q.rig];
    if (tier >= q.line) return { owned: true, lock: "Unlocked" };
    if (tier + 1 !== q.line) return { lock: "Get tier " + (q.line - 1) + " first" };
  }
  if (q.gate) {
    const [skill, goal, name] = q.gate;
    const current2 = skill === "level" ? p.level : skill === "quests" ? record(p).quests : p.skills?.[skill] || 0;
    if (current2 < goal) return { lock: skill === "level" ? "Reach level " + goal : current2 + " / " + goal + " " + name };
  }
  if (!shopSafe(p)) return { lock: "Return to town" };
  if ((p.inv.crystal || 0) < q.price) return { lock: "Need " + (q.price - (p.inv.crystal || 0)) + " more" };
  if (q.goods && Object.entries(q.goods).some(([k, n]) => (p.inv[k] || 0) > 1e9 - n)) return { lock: "Pack full" };
  return { action: "buy" };
}
function merchandiseAct(p, { id, item }, ctx = {}) {
  const q = typeof id === "string" && stock[id];
  if (!q || typeof item !== "string") return "Select an item from the shop.";
  const { action, lock: lock2 } = offer(p, q);
  if (lock2) return lock2;
  const serial = shopSerial(p);
  if (!Number.isSafeInteger(serial) || serial < 0 || serial >= Number.MAX_SAFE_INTEGER || item !== action + ":" + serial)
    return "Your pack changed. Review the order again.";
  const wallet = p.outfitter ??= { owned: {} };
  wallet.serial = serial + 1;
  if (action === "buy") {
    p.inv.crystal -= q.price;
    if (q.goods) {
      for (const [k, n] of Object.entries(q.goods)) p.inv[k] = (p.inv[k] || 0) + n;
    } else {
      wallet.owned ??= {};
      wallet.owned[id] = true;
      if (q.rig) delete p.fleet[q.rig];
    }
    ctx.progress?.(p, "buy", id);
    ctx.emit?.({ type: "craft", who: p.id, to: p.id, x: p.x, z: p.z, zone: p.zone });
  }
  if (q.slot) {
    p.attire ??= {};
    if (action === "remove") delete p.attire[q.slot];
    else p.attire[q.slot] = id;
    fitAttire(p);
  }
  return q.name + (action === "remove" ? " stored" : q.goods ? " packed" : " equipped") + (action === "buy" ? " \xB7 \u2212" + q.price + " crystals" : "");
}

// src/bellspire.js
var bellPorts = {
  glassfin: {
    name: "Glassfin Cay",
    route: "P",
    rating: 2,
    x: -92,
    z: -177,
    r: 10,
    sub: "The mirror quarry",
    sailOnly: true,
    description: "Break the reef curse and recover the western lens from Mirrorwing."
  },
  wicklight: {
    name: "Wicklight Isle",
    route: "Q",
    rating: 2,
    x: 92,
    z: -177,
    r: 10,
    sub: "The lantern foundry",
    sailOnly: true,
    description: "Gather cedar and drive the Blackwake Lamplighter from the kiln."
  },
  bellspire: {
    name: "Bellspire Castle",
    route: "R",
    rating: 3,
    x: 0,
    z: -268,
    r: 16,
    sub: "The Starfall gate",
    sailOnly: true,
    description: "Enter the castle and free Princess Iona before the last hour of the year slips away."
  }
};
var bellRooms = {
  gearhall: "Hall of Hours",
  belfry: "Midnight Belfry",
  registry: "Drowned Registry",
  tideworks: "Tide Engine",
  lanterncrown: "Lantern Crown",
  hourcourt: "Court of Hours"
};
var bellPatrols = {
  glassfin: [["wolf", -3, 7, 0, "Frog", "Ice hopper"], ["wisp", 3, 2, 0, "Wasp", "Shard fly"], ["ray", 0, -10, 0, "mirrorwing", "Mirrorwing", true]],
  wicklight: [["brawler", -3, 6, 0, "Skeleton_Warrior", "Blackwake looter"], ["wolf", 4, 1, 0, "Spider", "Kiln crawler"], ["sapper", 1, -10, 0, "lamplighter", "Blackwake Lamplighter", true]],
  bellspire: [["brawler", -3, 7, 0, "Skeleton_Warrior", "Blackwake boarding guard"], ["sapper", 5, 0, 0, null, "Blackwake grenadier"], ["wolf", -3, -6, 0, null, "Courtyard hound"]],
  gearhall: [["brawler", -2, 8, 0, "Skeleton_Warrior", "Broken automaton"], ["wisp", 4, -3, 0, "Skeleton_Mage", "Timekeeper\u2019s shadow"], ["wolf", -5, -10, 0, null, "Clockwork hound"]],
  registry: [["wolf", -10, 5, 0, "Frog", "Sump hopper"], ["wisp", 13, 1, 0, "Wasp", "Paste wasp"], ["ray", 1, -7, 0, "ray", "Vellum skate"]],
  tideworks: [["brawler", -6, 5, 0, "Skeleton_Warrior", "Stoker"], ["wolf", 8, 0, 0, "Spider", "Boiler mite"], ["wisp", 0, -9, 0, "caisson", "Caisson \xB7 Keeper of the Sluice", true]],
  hourcourt: [["wisp", 0, -5, 0, "collector", "The Collector", true]],
  belfry: [["wisp", 2, 7, 0, null, "Stray minute"], ["brawler", 0, -6, 0, "minutehand", "Captain Minutehand", true]]
};
var pair = (kind, x, z, w, d) => [-x, x].map((u) => [kind, u, z, w, d]);
var bellScenery = {
  glassfin: [
    ...pair("ice", 16, 9, 4, 3.8),
    ...pair("ice", 13, -5, 3.8, 3.8),
    ...pair("pine", 20, -14, 2, 2),
    ["vein", -12, 2, 2.8, 2.8],
    ["ice", 19, 0, 3, 3],
    ["spire", 6, -19, 4, 4],
    ["spire", -7, -18, 6, 6],
    ["shrine", 0, -18, 3, 2]
  ],
  wicklight: [
    ...pair("pine", 17, 11, 2, 2),
    ...pair("kiln", 13, -6, 5.5, 5.5),
    ...pair("pine", 20, -14, 2, 2),
    ["wood", 12, 2, 3.2, 2],
    ["pine", -14, 2, 2, 2],
    ...pair("watch", 8, -18, 4, 4),
    ["shrine", 0, -18, 3, 2]
  ],
  bellspire: [
    ...pair("tower", 16, 8, 5, 5),
    ...pair("tower", 16, -6, 5, 5),
    ...pair("hedge", 10, 0, 2, 9),
    ...pair("pine", 20, 1, 2, 2),
    ...pair("pine", 9, 11, 2, 2),
    ["wall", 0, -19, 48, 7],
    ...pair("tower", 6, -15, 4, 4)
  ],
  gearhall: [
    ["weststair", -17, 10, 4.4, 3.4],
    ["eastgate", 17, 10, 4.4, 3.4],
    ...pair("shelf", 9, 4, 11, 1.8),
    ...pair("shelf", 16, -7, 14, 1.8),
    ...pair("pillar", 7, 10, 1.7, 1.7),
    ...pair("pillar", 6, -12, 1.7, 1.7),
    ["dial", -17, 1, 2.8, 2.8],
    ["dial", 17, 1, 2.8, 2.8],
    ["dial", 0, -10, 2.8, 2.8],
    ["stairs", 0, -20, 6, 4]
  ],
  registry: [
    ...pair("canal", 6, 6, 5, 12),
    ...pair("canal", 11, -8, 8, 6),
    ["laundry", -17, 1, 5, 2],
    ["plates", 17, -3, 5, 1.7],
    ["press", 0, -16, 5, 3],
    ["lift", 14, -20, 5, 3],
    ...pair("files", 17, 8, 9, 1.6),
    ...pair("files", 7, -14, 1.6, 5)
  ],
  tideworks: [
    ...pair("pump", 11, 9, 5, 5),
    ...pair("pump", 8, -5, 4, 5),
    ...pair("pump", 19, -11, 4, 7),
    ["valve", -15, 0, 3, 2],
    ["valve", 0, 5, 3, 2],
    ["valve", 15, 0, 3, 2],
    ["meter", 0, -19, 8, 5],
    ["lift", 13, -19, 5, 4]
  ],
  lanterncrown: [
    ...pair("buttress", 14, 10, 3, 3),
    ...pair("buttress", 19, -6, 3, 3),
    ...pair("buttress", 10, -16, 3, 3),
    ["eastgate", 17, 5, 4.4, 3.4],
    ...pair("relay", 12, -4, 4, 4),
    ["prism", 0, -7, 6, 6],
    ["lift", 0, -20, 5, 3]
  ],
  hourcourt: [
    ...pair("dial", 12, -5, 3.6, 3.6),
    ...pair("hourglass", 15, 8, 3.6, 3.6),
    ...pair("hourglass", 10, -16, 3.6, 3.6),
    ...pair("screen", 20, 0, 2, 13),
    ["throne", 0, -18, 8, 6]
  ],
  belfry: [
    ...pair("pillar", 10, 9, 2, 2),
    ...pair("pillar", 12, 0, 2, 2),
    ...pair("pillar", 10, -10, 2, 2),
    ...pair("gear", 17, -5, 5, 5),
    ...pair("gear", 17, 7, 5, 5),
    ["ward", 0, -17, 3.2, 3.2]
  ]
};
function bellSight(a, b) {
  const fixtures = bellScenery[a.zone];
  if (!fixtures) return true;
  for (const [, x, z, w, d] of fixtures) {
    if (Math.min(a.x, b.x) > x + w / 2 || Math.max(a.x, b.x) < x - w / 2 || Math.min(a.z, b.z) > z + d / 2 || Math.max(a.z, b.z) < z - d / 2) continue;
    const dx = b.x - a.x, dz = b.z - a.z;
    if (!dx || !dz) return false;
    const t0 = (x - w / 2 - a.x) / dx, t1 = (x + w / 2 - a.x) / dx;
    const u0 = (z - d / 2 - a.z) / dz, u1 = (z + d / 2 - a.z) / dz;
    if (Math.max(0, Math.min(t0, t1), Math.min(u0, u1)) <= Math.min(1, Math.max(t0, t1), Math.max(u0, u1))) return false;
  }
  return true;
}
var poi = (id, name, x, z, npc = false) => ({ id, name, x, z, action: "bell", range: 2.3, npc });
var story = {
  glassfin: [poi("sable", "Sable \xB7 Diver", -4, 17, true), poi("vein", "Cut mirror ore", -12, 4.2), poi("mirror", "Read the ice log", 0, -16)],
  wicklight: [poi("ash", "Ash \xB7 Wick maker", 4, 17, true), poi("wood", "Salvage cedar", 12, 4), poi("fire", "Read the kiln ledger", 0, -16)],
  bellspire: [poi("warden", "Sen \xB7 Gatekeeper", -4, 17, true), poi("gate", "Enter the Hall of Hours", 0, -14)],
  gearhall: [
    poi("return", "Return to the courtyard", 0, 18),
    poi("dusk", "Dusk \xB7 West bell", -17, 3.2),
    poi("dawn", "Dawn \xB7 East bell", 17, 3.2),
    poi("weststair", "West stair \xB7 Drowned Registry", -17, 12.9),
    poi("eastgate", "East gate \xB7 Lantern Crown", 17, 12.9),
    poi("noon", "Noon \xB7 North bell", 0, -7.8),
    poi("stairs", "Ascend the belfry", 0, -16.5)
  ],
  registry: [
    poi("return", "Climb to the hall", 0, 18),
    poi("chit", "Laundry Chit 47", -17, 3),
    poi("plate", "Brass Doorplate 47", 17, -1),
    poi("print", "Copy the missing page", 0, -13),
    poi("engine", "Enter the Tide Engine", 14, -17)
  ],
  tideworks: [
    poi("return", "Return to the registry", 0, 18),
    poi("west", "West \xB7 2", -15, 2),
    poi("middle", "Middle \xB7 3", 0, 7),
    poi("east", "East \xB7 4", 15, 2),
    poi("balance", "Fit the spindle", 0, -15),
    poi("crown", "Cage lift \xB7 Lantern Crown", 13, -15.5)
  ],
  lanterncrown: [
    poi("return", "Descend to the engine", 0, 18),
    poi("homes", "Drain homes \xB7 Short beam", -12, -0.9),
    poi("pilots", "Guide boats \xB7 Flood homes", 12, -0.9),
    poi("brief", "Read Iona\u2019s diagram", 0, -2.5),
    poi("eastgate", "East gate \xB7 Court of Hours", 17, 7.9),
    poi("shortcut", "Service lift \xB7 Courtyard", 0, -17)
  ],
  hourcourt: [
    poi("return", "Return to Lantern Crown", 0, 18),
    poi("housedial", "West dial \xB7 Homes", -12, -2),
    poi("boatdial", "East dial \xB7 Boats", 12, -2),
    poi("throne", "Return the hour with Iona", 0, -13.4)
  ],
  belfry: [poi("return", "Descend to the hall", 0, 18), poi("iona", "Free Princess Iona", 0, -14.5, true)]
};
var bells = ["dawn", "noon", "dusk"];
var seals = { collector: ["seal", "Collector\u2019s seal \xB7 Turn the twin dials with Iona"], caisson: ["spindle", "Sluice spindle \xB7 Fit at six marks"], mirrorwing: ["glass", "West lens \xB7 Glassfin"], lamplighter: ["flame", "East lens \xB7 Wicklight"], minutehand: ["key", "Blackwake key \xB7 Free Iona"] };
var flags = (p) => p.catalog || {};
var has = (p, k) => !!flags(p)["bell:" + k];
var mark = (p, k) => {
  p.catalog ??= {};
  p.catalog["bell:" + k] = true;
};
var bellStage = (p) => bells.filter((k) => has(p, k)).length;
var bellLenses = (p) => Number(has(p, "glass")) + Number(has(p, "flame"));
var rescued = (p) => has(p, "rescue");
var valves = { west: 2, middle: 3, east: 4 };
var pressure = (p) => Object.entries(valves).reduce((n, [id, value]) => n + (has(p, id) ? value : 0), 0);
var routing = (p) => flags(p)["bell:route"];
var courtOpen = (p) => rescued(p) && has(p, "print") && has(p, "balance") && ["homes", "pilots"].includes(routing(p));
var restored = (p) => has(p, "finale");
var paired = (p) => restored(p) || !!(courtOpen(p) && has(p, "seal") && flags(p)["bell:paired"] === routing(p));
var dials = { housedial: "homes", boatdial: "pilots" };
function bellPoints(p) {
  const list = story[p.zone];
  if (!list) return [];
  return list.map((q) => {
    if (q.id === "iona" && rescued(p)) return poi("note", "Read the clockmaker\u2019s note", q.x, q.z);
    if (q.id === "eastgate" && !courtOpen(p)) return { ...q, name: q.name + " \xB7 Locked" };
    if (Object.hasOwn(dials, q.id)) {
      const label2 = paired(p) ? " \u2713" : !has(p, "seal") ? " \xB7 Sealed" : routing(p) === dials[q.id] ? " \xB7 Turn" : " \xB7 Iona";
      return { ...q, name: q.name + label2 };
    }
    if (restored(p) && (q.id === "homes" || q.id === "pilots")) return { ...q, name: (q.id === "homes" ? "Wash crews" : "Pilots") + " \xB7 First watch" + (q.id === routing(p) ? " \u2713" : "") };
    if (q.id === "throne" && restored(p)) return { ...q, name: "Read the restored register" };
    if (p.zone === "tideworks" && Object.hasOwn(valves, q.id))
      return { ...q, name: q.name + (has(p, q.id) ? " \xB7 Open" : " \xB7 Shut") };
    if (q.id === "balance" && has(p, "balance")) return { ...q, name: "Pressure steady \xB7 6" };
    if (q.id === "balance") return { ...q, name: "Fit spindle \xB7 " + pressure(p) + " / 6" };
    if ((bells.includes(q.id) || ["plate", "chit", "print"].includes(q.id)) && has(p, q.id) || q.id === routing(p)) return { ...q, name: q.name + " \u2713" };
    if (q.id === "vein" || q.id === "wood") {
      const n = Math.ceil(p.nodeTimers?.[q.id] || 0);
      if (n > 0) return { ...q, name: q.name + " \xB7 " + n + "s" };
    }
    return q;
  });
}
function bellHint(p) {
  switch (p.zone) {
    case "glassfin":
      return has(p, "glass") ? "West lens found \xB7 Ore in the west" : "Hunt Mirrorwing in the north";
    case "wicklight":
      return has(p, "flame") ? "East lens found \xB7 Cedar in the east" : "Defeat the Lamplighter in the north";
    case "bellspire":
      if (restored(p)) return "Bellspire restored \xB7 Sen is at the quay";
      if (courtOpen(p)) return "North to the hall \xB7 East gate to the crown";
      return rescued(p) ? "North to the hall \xB7 West stair to the registry" : "Visit Sen, then cross the courtyard";
    case "registry":
      if (has(p, "print")) return "Take the northeast lift to the Tide Engine";
      if (!has(p, "chit")) return "West rack \xB7 Look for a laundry chit";
      return has(p, "plate") ? "Ink the press in the north" : "East wall \xB7 Find Doorplate 47";
    case "tideworks":
      if (has(p, "balance")) return "Ride the northeast cage to the crown";
      if (!has(p, "spindle")) return "Defeat Caisson for the spindle \xB7 North";
      return pressure(p) === 6 ? "Fit the spindle in the north" : "Open valves totaling 6 \xB7 Now " + pressure(p);
    case "lanterncrown":
      if (!rescued(p)) return "Lift north to courtyard \xB7 Free Iona first";
      if (restored(p)) return "Bellspire restored \xB7 Lift north to the quay";
      return courtOpen(p) ? "Take the east gate to the Court of Hours" : "Choose a relay \xB7 Homes west or boats east";
    case "hourcourt":
      if (restored(p)) return "The hour is yours \xB7 South to Lantern Crown";
      if (!courtOpen(p)) return "Return south \xB7 Set a beam at Lantern Crown";
      if (!has(p, "seal")) return "Face the Collector under the great clock";
      if (paired(p)) return "Return the hour at the northern throne";
      return routing(p) === "homes" ? "Turn the west dial \xB7 Iona takes the east" : "Turn the east dial \xB7 Iona takes the west";
    case "gearhall":
      if (restored(p)) return "Bellspire restored \xB7 Courtyard south";
      if (courtOpen(p)) return "East gate \xB7 Shortcut to Lantern Crown";
      if (rescued(p)) return "Take the west stair to the registry";
      return ["Ring Dawn in the east", "Ring Noon in the north", "Ring Dusk in the west", "Climb the northern stairs"][bellStage(p)];
    case "belfry":
      if (rescued(p)) return restored(p) ? "Bellspire restored \xB7 South to the hall" : courtOpen(p) ? "Return south \xB7 East gate in the hall" : "Return south \xB7 West stair in the hall";
      return has(p, "key") ? "Unlock Iona\u2019s ward in the north" : "Defeat Captain Minutehand";
  }
  return "";
}
function bellVictory(w, p, m) {
  if (!m.elite || !bellPatrols[m.zone] || !Object.hasOwn(seals, m.skin)) return;
  if (m.skin === "collector" && (m.zone !== "hourcourt" || !courtOpen(p))) return;
  const [key2, label2] = seals[m.skin];
  if (has(p, key2)) return;
  mark(p, key2);
  p.inv.crystal += 12;
  w.rewardCheckpoint = true;
  w.events.push({ type: "notice", to: p.id, msg: label2 + " \xB7 +12 crystals" });
}
var dialogue = {
  sable: "Sable: Iona split her lens in two. Mirrorwing swallowed our half. Find it north of the quarry.",
  ash: "Ash: The Lamplighter feeds our lens to his furnace each night. Stop him before the tide turns.",
  mirror: "Ice log \xB7 The tide froze at eleven. Every reflection still shows a different time.",
  fire: "Kiln ledger \xB7 Six hours of oil sold. One hour delivered. The Blackwake took the other five."
};
function pay(p, loot) {
  for (const [k, v] of Object.entries(loot)) p.inv[k] = (p.inv[k] || 0) + v;
}
function bellAct(w, p, q, ctx, go) {
  const id = q.id;
  const event3 = (type) => ctx.emit({ type, x: p.x, z: p.z, zone: p.zone, who: p.id });
  function step2(zone, z, msg, back = false, x = 0) {
    go(zone, x, z);
    p.mode = "fight";
    if (back) p.yaw = 0;
    p.invuln = Math.max(p.invuln || 0, 1.5);
    event3("door");
    return msg;
  }
  if (id === "return") {
    if (p.zone === "registry") return step2("gearhall", 14, "Hall of Hours \xB7 Bells north, courtyard south.", true, -17);
    if (p.zone === "tideworks") return step2("registry", -15, "Drowned Registry \xB7 South to the hall.", true, 14);
    if (p.zone === "hourcourt") return step2("lanterncrown", 9, "Lantern Crown \xB7 Take the north lift to the courtyard.", true, 17);
    if (p.zone === "lanterncrown") return step2("tideworks", -14, "Tide Engine \xB7 South to the registry.", true, 13);
    if (p.zone === "belfry") return step2("gearhall", -15, "Hall of Hours \xB7 South to the courtyard.", true);
    return step2("bellspire", -12, "Starfall gate \xB7 South to the ferry.", true);
  }
  if (id === "gate") return step2("gearhall", 18, rescued(p) ? bellHint({ ...p, zone: "gearhall" }) : "Dawn, Noon, Dusk to open the belfry. West stair to the drowned registry.");
  if (id === "eastgate") {
    if (!courtOpen(p)) return "Set a beam at Lantern Crown to open both east gates. " + bellHint(p);
    if (p.zone === "gearhall") return step2("lanterncrown", 18, "Follow the east wall to the Court of Hours.");
    return step2("hourcourt", 18, has(p, "seal") ? bellHint({ ...p, zone: "hourcourt" }) : "Iona: The Collector put a price on our last hour. Take his seal and we can wind both clocks.");
  }
  if (Object.hasOwn(dials, id)) {
    if (!courtOpen(p) || !has(p, "seal") || paired(p)) return bellHint(p);
    if (dials[id] !== routing(p)) return "Iona: I have this one. " + bellHint(p);
    p.catalog["bell:paired"] = routing(p);
    if (flags(p)["iona:stance"] !== "rest") ctx.emit({
      type: "iona",
      kind: "link",
      to: p.id,
      who: p.id,
      zone: p.zone,
      x: -q.x,
      y: 1.61,
      z: -4.84
    });
    w.rewardCheckpoint = true;
    event3("quest");
    return "Iona: On three. One, two\u2026 There! The throne is open. Bring him his bill.";
  }
  if (id === "throne") {
    if (restored(p)) return "Glass Lane, Number 47 \xB7 Occupied. A child has drawn a little brass crown over the seven.";
    if (!courtOpen(p) || !paired(p)) return bellHint(p);
    mark(p, "finale");
    pay(p, { crystal: 64, prismglass: 4 });
    p.hp = p.maxHp;
    w.rewardCheckpoint = true;
    event3("victory");
    return (routing(p) === "homes" ? "The steps dry first. Neighbors carry lamps out to the ships." : "The boats land first. Their crews row back for Glass Lane.") + " Iona: We got our hour back! +64 crystals \xB7 +4 prism glass";
  }
  if (id === "weststair") return step2("registry", 18, "Find two copies of the same address. The press will do the rest.");
  if (id === "chit" || id === "plate") {
    if (!has(p, id)) {
      mark(p, id);
      w.rewardCheckpoint = true;
      event3("quest");
    }
    return id === "chit" ? "Laundry Chit 47 \xB7 \u201COne good shirt, two cuffs turned, starch paid. Please leave it upstairs.\u201D" : "Brass Doorplate 47 \xB7 Glass Lane, Honeybell. Someone filed the street name off the front.";
  }
  if (id === "print") {
    if (!has(p, "chit") || !has(p, "plate")) return bellHint(p);
    if (!has(p, "print")) {
      mark(p, "print");
      w.rewardCheckpoint = true;
      event3("quest");
    }
    return "Carbon copy \xB7 \u201CGlass Lane. Occupied.\u201D A second hand struck that out. \u201CEmpty. Safe to flood.\u201D";
  }
  if (id === "engine") {
    if (!has(p, "print")) return bellHint(p);
    return step2("tideworks", 18, "The beacon runs on a captured hour of tide. Set six marks of pressure to shift its weight.");
  }
  if (Object.hasOwn(valves, id)) {
    if (has(p, "balance")) return "The spindle is seated. All three valves are locked.";
    p.catalog["bell:" + id] = !has(p, id);
    w.rewardCheckpoint = true;
    event3("harvest");
    const n = pressure(p);
    return "Pressure " + n + " / 6 \xB7 " + (n > 6 ? "Too high. Shut a valve." : n < 6 ? "Open another valve." : bellHint(p));
  }
  if (id === "balance") {
    if (has(p, "balance")) return bellHint(p);
    if (!has(p, "spindle") || pressure(p) !== 6) return bellHint(p);
    mark(p, "balance");
    w.rewardCheckpoint = true;
    event3("quest");
    return "The cage lift starts to climb. A child\u2019s stocking slips out of the intake.";
  }
  if (id === "crown") {
    if (!has(p, "balance")) return bellHint(p);
    return step2("lanterncrown", 18, bellHint({ ...p, zone: "lanterncrown" }));
  }
  if (id === "brief") return restored(p) ? "Two dials, one hour. The first bell sets the watch. The second brings the others home." : "Iona\u2019s diagram \xB7 West drains Glass Lane. East guides hospital boats. Set one to open the east gate.";
  if (id === "homes" || id === "pilots") {
    if (!rescued(p) || !has(p, "balance") || !has(p, "print")) return "Iona\u2019s ward holds the relay shut. Free her in the belfry.";
    const first = !has(p, "paid");
    p.catalog["bell:route"] = id;
    if (first) {
      mark(p, "paid");
      pay(p, { crystal: 36, prismglass: 2 });
    }
    w.rewardCheckpoint = true;
    event3(first ? "victory" : "quest");
    if (restored(p)) return id === "homes" ? "The wash crews take first watch. The pilots light the outer buoys." : "The hospital boats take first watch. The wash crews tend the stairs.";
    return (id === "homes" ? "First steps appear on Glass Lane. A boat turns back." : "A hospital boat signals safe passage. Glass Lane goes under.") + (first ? " +36 crystals \xB7 +2 prism glass" : "") + " East gate open.";
  }
  if (id === "shortcut") return step2("bellspire", -12, "Courtyard \xB7 The gate is behind you.", true);
  if (id === "stairs") {
    if (bellStage(p) < 3) return bellHint(p);
    return step2("belfry", 18, bellHint({ zone: "belfry", catalog: p.catalog }));
  }
  if (id === "wood" || id === "vein") {
    if (p.nodeTimers[id] > 0) return "Ready in " + Math.ceil(p.nodeTimers[id]) + "s.";
    p.nodeTimers[id] = 45;
    pay(p, id === "wood" ? { timber: 4, scrap: 2 } : { ore: 3, pearl: 1 });
    event3("harvest");
    return id === "wood" ? "+4 timber \xB7 +2 scrap" : "+3 ore \xB7 +1 pearl";
  }
  if (id === "warden") {
    if (!rescued(p)) return "Sen: Princess Iona made that clock. She locked herself inside it to save the last hour. Follow the sun in the hall.";
    if (bellLenses(p) === 2 && !has(p, "lenses")) {
      mark(p, "lenses");
      pay(p, { prismglass: 3, crystal: 28 });
      w.rewardCheckpoint = true;
      event3("quest");
      return "Beacon restored \xB7 +3 prism glass \xB7 +28 crystals";
    }
    if (restored(p)) return (flags(p)["bell:paired"] === "homes" ? "Sen: Mum lit the first boat home with her kitchen lamp. She wants the oil back." : "Sen: A hospital pilot brought Mum home. She sent him back with soup.") + (has(p, "lenses") ? "" : " Bring me both lenses.");
    if (routing(p)) {
      const response2 = routing(p) === "homes" ? "Sen: Mum sent me her front step in a sketch. I\u2019d forgotten it had a crack." : "Sen: The hospital boat got through. Mum\u2019s sleeping up here tonight.";
      return response2 + (has(p, "lenses") ? "" : " Bring both lenses.");
    }
    if (has(p, "lenses")) return "Sen: Both lenses are back. I still can\u2019t find Mum\u2019s street in the registry. Try the west stair.";
    return "Sen: Bring me both lenses to relight the beacon. Hunt " + (!has(p, "glass") ? "Mirrorwing on Glassfin Cay." : "the Lamplighter on Wicklight.");
  }
  if (bells.includes(id)) {
    const stage = bellStage(p);
    if (stage === 3) return "The hour is set. Climb the north stairs.";
    if (id !== bells[stage]) return "The bell waits. " + bellHint(p) + ".";
    mark(p, id);
    w.rewardCheckpoint = true;
    event3("quest");
    return stage === 2 ? "The belfry is open. Climb the northern stairs." : bellHint(p) + ".";
  }
  if (id === "note") return "Iona\u2019s note \xB7 I saw a curtain move in an \u201Cempty\u201D house. That\u2019s when I stopped the clock. Look for Number 47.";
  if (id === "iona") {
    if (rescued(p)) return bellHint(p);
    if (!has(p, "key")) return "Iona: Minutehand carries the key. Take it from him!";
    mark(p, "rescue");
    pay(p, { crystal: 50, shard: 4, potion: 2 });
    p.hp = p.maxHp;
    w.rewardCheckpoint = true;
    event3("victory");
    return "Princess Iona joins your party! +50 crystals \xB7 +4 shards \xB7 +2 tonics. Take the west stair in the hall.";
  }
  event3("talk");
  return dialogue[id];
}
function bellStrike(m, target, k, { ring: ring2, lane, fan, t }) {
  switch (m.skin) {
    case "mirrorwing":
      if (k % 2) {
        m.tell = "Refraction \xB7 step sideways";
        lane("frost", 1.38, 5.2);
      } else {
        m.tell = "Cold wake \xB7 roll outward";
        ring2("tide", target, 1.88, 1.5);
      }
      return true;
    case "lamplighter":
      if (k % 2) {
        m.tell = "Furnace \xB7 leave the circle";
        ring2("powder", target, 2.46, 2.61);
      } else {
        m.tell = "Spark fan \xB7 step back";
        fan("powder", target, 3, 2.74, 1.42, 2.6);
      }
      return true;
    case "collector": {
      const late = m.hp <= m.maxHp / 2;
      if (k % 3 === 0) {
        m.tell = "Minute sweep \xB7 cross the line";
        lane("frost", 1.21, 6.25);
      } else if (k % 3 === 1) {
        m.tell = "Ledger \xB7 step back";
        fan("tide", target, 3, 2.77, 1.51, 1.9);
      } else {
        m.tell = "Eleven o\u2019clock \xB7 circle out";
        ring2("slam", target, 2.47, 0, t + 0.08);
      }
      if (late) {
        m.tell += " \xB7 Keep moving";
        ring2("frost", target, 2.19, 1.6, t + 0.64);
      }
      return true;
    }
    case "caisson":
      if (k % 3 === 0) {
        m.tell = "Pressure jets \xB7 step back";
        fan("tide", target, 3, 2.58, 1.48, 1.65);
      } else if (k % 3 === 1) {
        m.tell = "Spindle \xB7 cross the line";
        lane("frost", 1.27, 6.23);
      } else {
        m.tell = "Piston \xB7 leave the shadow";
        ring2("slam", target, 2.54, 0, t + 0.21);
      }
      return true;
    case "minutehand":
      if (k % 2) {
        m.tell = "Hour hand \xB7 cross the line";
        lane("frost", 1.19, 5.82, t + 0.15);
      } else {
        m.tell = "Pendulum \xB7 leave the dial";
        ring2("slam", m, 2.81, 0, t + 0.13);
      }
      return true;
  }
  return false;
}
var bellLife = (skin) => skin === "collector" ? 2.6 : skin === "caisson" ? 1.69 : skin === "minutehand" ? 1.96 : skin === "lamplighter" ? 1.61 : skin === "mirrorwing" ? 1.13 : 1;

// src/map.js
var zones = {
  ...bellPorts,
  ...Object.fromEntries(Object.entries(outports).map(([id, { name, route: route2, description, rating, guardian }]) => [id, { name, route: route2, description, rating, sub: guardian }])),
  harbor: { name: "Lumina Harbor", sub: "Honeybell village", rating: 0, route: "H", description: "Tend the garden, visit friends and furnish your cottage." },
  orchid: { name: "Orchid Wilds", sub: "The pollinator\u2019s road", rating: 1, route: "G", description: "Follow the moths to the Petal Sigil. Hunt the Briar Matriarch." },
  ember: { name: "Emberblast Citadel", sub: "Powder district", rating: 2, route: "A", description: "Chain powder kegs to break the siege. Watch the rooftops." },
  caldera: { name: "Shattered Caldera", sub: "The Ruinlands", rating: 4, route: "B", description: "Cross the lava rifts. Challenge the crystal wing and the demolisher." },
  frost: { name: "Frostpine Outpost", sub: "Snowbell Reach", rating: 3, route: "C", description: "Shatter the ice and seek the winter guardian for holiday loot." },
  gale: { name: "Galehaven", sub: "The clockwork city", rating: 3, route: "I", description: "Buy explosives on the quay. Raid the Brass Admiral\u2019s vaults and recover the Brass Sigil." },
  lagoon: { name: "Starling Depths", sub: "The drowned choir", rating: 4, route: "J", description: "Find the Star Sigil beyond the coral. Face the Sunken Oracle beneath the bells." },
  sea: { name: "Nine Shores", sub: "The Tidebound Passage", rating: 0, route: "D", description: "Pilot a skiff, fish the shoals and moor at sixteen ports." },
  arena: { name: "Sunspire Arena", sub: "The dueling circle", rating: 1, route: "E", description: "Meet a sparring partner for an opt-in duel. Spectators stay safe." },
  settlement: { name: "Willowstead", sub: "The founders\u2019 strand", rating: 0, route: "F", description: "Gather supplies, build a homestead and visit other settlements." }
};
var houses = [
  ["home", "Honeybell Cottage", -11, -10, 6, 5],
  ["manor", "Stonewake Manor", -19, 3, 6, 6],
  ["chalet", "Hollylight Chalet", 0, -15, 7, 6],
  ["library", "Starfall Observatory", 18, -12, 7, 6],
  ["inn", "The Gilded Gull", 10, -7, 7, 6],
  ["forge", "Flint\u2019s Forge", 19, 3, 6, 5],
  ["market", "Crystal Market", 11, 10, 6, 5]
].map(([id, name, x, z, w, d]) => ({ id, name, x, z, w, d }));
var plots = Array.from({ length: 12 }, (_, id) => ({ id, x: -11.5 + 2 * (id % 4), z: -4 + 2 * Math.floor(id / 4) }));
var sites = [["pond", "Fisher\u2019s pier", -6, 19], ["wild", "Wild berries", -17, 12], ["fir", "Silver firs", -20, -8], ["ore", "Lumen vein", 18, 14], ["orchard", "Apple grove", -10, 10], ["well", "Garden well", -14, -2]].map(([id, name, x, z]) => ({ id, name, x, z }));
var npcHomes = { mira: { x: -9, z: -6 }, pipkin: { x: -4, z: 1 }, clove: { x: 8, z: -2 }, flint: { x: 17, z: 7 }, lark: { x: -1, z: -9 }, finch: { x: 3, z: 16 }, rosie: { x: -14, z: 7 }, pearl: { x: 7, z: 10 }, ivo: { x: 17, z: -6 } };
var wharves = [
  { id: "shipyard", action: "shipyard", name: "Tideglass Shipyard", x: -13.5, z: 31.5, range: 3.2 },
  { id: "challenges", action: "challenges", name: "Sunflare Ring", x: 13.5, z: 31.5, range: 3.2 }
];
var wharfSize = { width: 13, length: 12, bridge: 3.8, shore: 19 };
var dock = { x: 0, z: 22 };
var entrance = (h) => ({ x: h.x, z: h.z + h.d / 2 + 0.8 });
var exit = { x: 0, z: 4 };
var settlementPlots = Array.from({ length: 8 }, (_, id) => ({ id, x: id % 2 ? 10 : -10, z: -17 + 9 * Math.floor(id / 2) }));
var settlementSites = [
  ["pine", -18, -11, "Timber grove"],
  ["quarry", 18, -11, "Stone quarry"],
  ["grove", -18, 7, "Cider orchard"],
  ["dock", 15, 18, "Angler\u2019s dock"]
].map(([id, x, z, name]) => ({ id, x, z, name, kind: id }));

// src/sea.js
var bounds = { left: -300, right: 300, top: -322, bottom: 178 };
var seaLimit = Math.max(...Object.values(bounds).map(Math.abs));
var islands = (
  /** @type {[string,string,number,number,number][]} */
  [
    ...Object.entries(bellPorts).map(([id, q]) => [id, q.name, q.x, q.z - q.r - (id === "bellspire" ? 5 : 4), q.r]),
    ["harbor", "Honeybell Roads", 0, 34, 9],
    ["ember", "Emberbreak", -83, -84, 9],
    ["caldera", "The Violet Teeth", 87, -85, 10],
    ["frost", "Snowbell Light", 0, -125, 8],
    ["bloom", "Petal Isle", -38, 3, 7],
    ["shoal", "Pearl Strand", 45, 2, 7],
    ["mist", "Moonpine Isle", -8, -45, 7],
    ["sun", "Sunspoke Cay", -100, -20, 6],
    ["gale", "Galehaven", 109, -17, 5],
    ["seals", "Seal Banks", -56, -121, 4],
    ["spire", "Storm Crown", 36, -88, 4],
    ["orchid", "Orchid Wilds", -90, 38, 4],
    ["lagoon", "Starling Depths", 87, 44, 5],
    ["kestrel", "Kestrel Atoll", -181, -38, 9],
    ["scribe", "Scribe Reef", 188, -33, 10],
    ["aurora", "Aurora Sanctuary", 122, -141, 8],
    ...Object.entries(outports).map(([id, q]) => [id, q.name, q.x, q.z - q.r - 5, q.r]),
    ["settlement", "The Lantern Willow", -45, 81, 7]
  ].map(([id, name, x, z, r]) => ({ id, name, x, z, r }))
);
var seaSurveys = islands.filter((i) => ["rime", "cinder", "falls", "solar", "orbit"].includes(i.id)).map((i) => {
  const a = Math.atan2(-i.x, -i.z) + (i.id === "cinder" ? 0.48 : 0.87);
  return { name: i.name, id: i.id, x: Math.round(i.x + (i.r + 5) * Math.sin(a)), z: Math.round(i.z + (i.r + 5) * Math.cos(a)), range: 3.5 };
});
function surveyReef(p, ctx) {
  if (p.duel) return;
  for (const q of seaSurveys) {
    if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 > q.range ** 2) continue;
    const id = "relic:" + q.id;
    p.catalog ??= {};
    if (p.catalog[id]) return;
    p.catalog[id] = true;
    const count4 = seaSurveys.filter((i) => p.catalog["relic:" + i.id]).length;
    const crystals = count4 === seaSurveys.length ? 20 : 5;
    p.inv.crystal = (p.inv.crystal || 0) + crystals;
    ctx.emit({ type: "quest", zone: "sea", who: p.id, x: p.x, z: p.z });
    ctx.emit({ type: "notice", to: p.id, msg: q.name + " charted \xB7 " + count4 + "/" + seaSurveys.length + " \xB7 +" + crystals + " crystals" });
    return;
  }
}
function localBerth(id, name) {
  const { x, z, r } = islands.find((i) => i.id === id);
  return [id, name, x, z + (id === "harbor" ? -1 : 1) * (r + 3)];
}
var ports = (
  /** @type {[string,string,number,number][]} */
  [
    ...Object.entries(bellPorts).map(([id, q]) => [id, q.name, q.x, q.z]),
    localBerth("harbor", "Lumina Harbor"),
    localBerth("orchid", "Orchid Wilds"),
    localBerth("ember", "Emberblast Citadel"),
    localBerth("gale", "Galehaven"),
    localBerth("lagoon", "Starling Depths"),
    localBerth("caldera", "Shattered Caldera"),
    ...Object.entries(outports).map(([id, q]) => [id, q.name, q.x, q.z]),
    localBerth("settlement", "Willowstead \xB7 Home islands"),
    localBerth("frost", "Frostpine Outpost")
  ].map(([id, name, x, z]) => ({ id, name, x, z, range: 4 }))
);
var hotspots = (
  /** @type {[string,string,number,number][]} */
  [
    ["pearl", "Pearl shallows", 0, 6],
    ["kelp", "Honeykelp beds", -55, -38],
    ["reef", "Coral shelf", 56, -35],
    ["lantern", "Lantern trench", -12, -86],
    ["ice", "Glacier run", 101, -112],
    ["whisker", "Whisker Bay", 14, 18],
    ["rime", "Rime Channel", -221, -85],
    ["basalt", "Basalt Reef", 229, -120],
    ["fern", "Fern Falls", -151, 102],
    ["palace", "Court shoals", 141, 109],
    ["zenith", "Starlight Pool", 25, 120],
    ["mirror", "Mirror Shoal", -135, -217],
    ["wick", "Candlewater", 135, -217],
    ["chime", "Belfry Deep", 33, -270]
  ].map(([id, name, x, z]) => ({ id, name, x, z, range: 3.4 }))
);
var lanterns = (
  /** @type {[string,string,number,number,string][]} */
  [
    ["kestrel", "Kestrel Strait", -181, -9, "dolphin"],
    ["scribe", "Scribe Reef", 188, -3, "turtle"],
    ["aurora", "Aurora Shrine", 62, -139, "leviathan"]
  ].map(([id, name, x, z, creature]) => ({ id, name, x, z, creature, range: 3.4, patrol: 7 }))
);
var whirlpools = (
  /** @type {[string,number,number][]} */
  [
    ["Pearl Eddy", 0, -10],
    ["Rose Riptide", -62, 14],
    ["Siren\u2019s Turn", 26, -55],
    ["Ember Narrows", -108, -59],
    ["Oracle\u2019s Wheel", 131, -81],
    ["Seal Sound", -122, -117],
    ["Dawn Current", -67, 61],
    ["Dusk Current", 67, 60],
    ["Winter\u2019s Eye", -25, -151],
    ["Kingfisher Sound", -211, 26],
    ["Starboard Reach", 222, 34],
    ["Jade Gyre", -78, 135],
    ["Crown Riptide", 78, 137],
    ["Salt Orchard", -234, -210],
    ["East Breaker", 226, -206],
    ["Flint Channel", -62, -216],
    ["Tallow Shoal", 63, -213],
    ["Counterweight", -37, -287],
    ["Broken Dial", 76, -274],
    ["Herring Spiral", -126, 16],
    ["Sapphire Sound", 138, 14]
  ].map(([name, x, z]) => ({ name, x, z, r: tuning.spinner.pull, radius: tuning.spinner.pull, core: tuning.spinner.radius }))
);
function isOpenSea(x, z, pad = 0) {
  if (!Number.isFinite(x + z) || x < bounds.left || x > bounds.right || z < bounds.top || z > bounds.bottom) return false;
  if (x > 2.1 - pad && x < 5.9 + pad && z > 19.4 - pad && z < 28 + pad) return false;
  for (const p of ports) {
    const inland = (z - p.z) * (p.id === "harbor" ? 1 : -1);
    if (inland > 1.36 - pad && inland < 7 + pad && Math.abs(x - p.x) < 2.12 + pad) return false;
  }
  for (const i of islands) {
    const dx = x - i.x, dz = z - i.z;
    if (dx * dx + dz * dz < (i.r + 0.82 + pad) ** 2) return false;
  }
  return true;
}
var width = bounds.right - bounds.left + 1;
var size = width * (bounds.bottom - bounds.top + 1);
var index = (x, z) => (z - bounds.top) * width + x - bounds.left;
var at = (i) => ({ x: i % width + bounds.left, z: Math.floor(i / width) + bounds.top });
var chart = new Uint8Array(size);
var search;
function beginRoute() {
  search ??= { seen: new Uint32Array(size), cost: new Int32Array(size), parent: new Int32Array(size), epoch: 0 };
  if (++search.epoch > 4294967295) {
    search.seen.fill(0);
    search.epoch = 1;
  }
  return search;
}
function safe(x, z) {
  if (x < bounds.left || x > bounds.right || z < bounds.top || z > bounds.bottom) return false;
  const k = index(x, z);
  if (!chart[k]) {
    const clear3 = isOpenSea(x, z, 0.28) && !whirlpools.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < (a.radius + 0.55) ** 2);
    chart[k] = clear3 ? 1 : 2;
  }
  return chart[k] === 1;
}
var searchWidth = Math.ceil(Math.max(...islands.map((i) => i.r))) + 2;
function closestWater(q) {
  const x = Math.round(q.x), z = Math.round(q.z);
  if (safe(x, z)) return index(x, z);
  let best2, dist5 = Infinity;
  for (let a = x - searchWidth; a <= x + searchWidth; a++) for (let b = z - searchWidth; b <= z + searchWidth; b++) {
    const d = (a - q.x) ** 2 + (b - q.z) ** 2;
    if (d < dist5 && safe(a, b)) {
      best2 = index(a, b);
      dist5 = d;
    }
  }
  return best2;
}
var offsets = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function seaPath(p, end) {
  if (!isOpenSea(p.x, p.z) || !Number.isFinite(end.x + end.z) || end.x < bounds.left || end.x > bounds.right || end.z < bounds.top || end.z > bounds.bottom) return [];
  const start2 = closestWater(p), goal = closestWater(end);
  if (start2 === void 0 || goal === void 0) return [];
  const dest = at(goal), heap = [], { seen, cost: cost2, parent, epoch } = beginRoute();
  function enqueue(k, g, prev) {
    const q = at(k), dx = Math.abs(q.x - dest.x), dz = Math.abs(q.z - dest.z);
    const score2 = g + 1.12 * (10 * Math.max(dx, dz) + 4 * Math.min(dx, dz));
    seen[k] = epoch;
    cost2[k] = g;
    parent[k] = prev;
    let i = heap.length;
    while (i && heap[i - 1 >> 1].score > score2) {
      heap[i] = heap[i - 1 >> 1];
      i = i - 1 >> 1;
    }
    heap[i] = { k, g, score: score2 };
  }
  enqueue(start2, 1, -1);
  while (heap.length) {
    const { k, g } = heap[0], last = heap.pop();
    if (k === goal) {
      const steps = [];
      let continuation = 0;
      for (let j = k; j !== -1; j = parent[j]) {
        const delta = parent[j] - j;
        if (delta !== continuation || parent[j] === -1) steps.push(at(j));
        continuation = delta;
      }
      if (Math.hypot(p.x - steps.at(-1).x, p.z - steps.at(-1).z) < 0.23) steps.pop();
      return steps.reverse();
    }
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let j = i * 2 + 1;
        if (j + 1 < heap.length && heap[j + 1].score < heap[j].score) j++;
        if (last.score <= heap[j].score) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = last;
    }
    if (g !== cost2[k]) continue;
    const { x, z } = at(k);
    for (const [u, v] of offsets) {
      const a = x + u, b = z + v;
      if (!safe(a, b) || u && v && (!safe(a, z) || !safe(x, b))) continue;
      const next = index(a, b), total2 = g + (u && v ? 14 : 10);
      if (seen[next] !== epoch || total2 < cost2[next]) enqueue(next, total2, k);
    }
  }
  return [];
}

// src/angling.js
var fish = [
  ["Bellfin", 19, 44, ""],
  ["Rose carp", 31, 88, "kelp"],
  ["Pearl skate", 54, 148, "pearl"],
  ["Lantern eel", 65, 169, "lantern"],
  ["Solar marlin", 128, 296, "reef"],
  ["Glacier cod", 40, 109, "ice"],
  ["Orchid oarfish", 184, 455, "orchid"],
  ["Thunder sailfish", 132, 326, "gale"],
  ["Sunburst manta", 217, 489, "lagoon"],
  ["Honeybell trout", 22, 56, "pond"],
  ["Whisker catfish", 53, 103, "whisker"],
  ["Frostblade tuna", 87, 221, "rime"],
  ["Cinder lionfish", 24, 48, "basalt"],
  ["Emerald arowana", 63, 119, "fern"],
  ["Crown butterflyfish", 17, 39, "palace"],
  ["Comet ray", 121, 393, "zenith"],
  ["Rime narwhal eel", 154, 355, "rime"],
  ["Sun emperor", 98, 232, "palace"],
  ["Eclipse manta", 305, 615, "zenith"],
  // Keep the first 19 journal indices stable across both shores.
  ["Looking-glass perch", 20, 51, "mirror"],
  ["Wicklight koi", 45, 127, "wick"],
  ["Chiming ribbonfish", 115, 319, "chime"],
  ["Starmap skate", 141, 355, "mirror"],
  ["Firework sailfish", 154, 392, "wick"],
  ["Midnight leviathan", 408, 812, "chime"]
].map(([name, min7, max7, id]) => ({ name, min: min7, max: max7, id }));
var rareFish = [6, 7, 8];
var trophyFish = [16, 17, 18, 22, 23, 24];
var longCast = (i) => i === 18 || i === 24;
var rods = [
  { name: "Cork & cane", range: 8, at: 0 },
  { name: "Silver braid", range: 10, at: 4 },
  { name: "Starlight reel", range: 12, at: 12 }
];
var tackle = (p) => rods[p.skills?.fishing >= 12 ? 2 : p.skills?.fishing >= 4 ? 1 : 0];
var shoalAt = (q) => hotspots.find((h) => Math.hypot(h.x - q.x, h.z - q.z) <= h.range);
function castTarget(p, hit) {
  const reach3 = tackle(p).range;
  function target(dx, dz) {
    const d = Math.hypot(dx, dz);
    if (!(d > 0.01 && Number.isFinite(d))) return null;
    const length = Math.min(reach3, Math.max(2.5, d));
    const count4 = Math.ceil(length / 0.25);
    const x = dx / d * length, z = dz / d * length;
    for (let i = 1; i <= count4; i++) if (!isOpenSea(p.x + x * i / count4, p.z + z * i / count4)) return null;
    return { x: p.x + x, z: p.z + z };
  }
  if (hit) return Number.isFinite(hit.x) && Number.isFinite(hit.z) ? target(hit.x - p.x, hit.z - p.z) : null;
  const spot = shoalAt(p), facing3 = p.yaw || 0;
  const direction = spot ? Math.atan2(spot.x - p.x, spot.z - p.z) : facing3 + 1.12;
  let fallback = null;
  for (let i = 0; i < 16; i++) {
    const a = direction + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / 8;
    const length = spot ? 2.78 : 4.2;
    const point2 = target(Math.sin(a) * length, Math.cos(a) * length);
    if (!point2) continue;
    if (!spot || shoalAt(point2) === spot) return point2;
    fallback ??= point2;
  }
  return fallback;
}
var ground = (i) => i === 0 ? { x: 0, z: 15, range: 1.8, name: "Open water" } : (rareFish.includes(i) ? ports : hotspots).find((q) => q.id === fish[i].id);
function tideAt(p) {
  return rareFish.find((i) => {
    const q = ground(i);
    return q && Math.hypot(q.x - p.x, q.z - p.z) <= 6;
  });
}
function gauge(line2, time) {
  const age = time - line2.bite;
  const position2 = age < 0 ? 0 : 1 - Math.abs(age / 1.35 % 2 - 1);
  return { position: position2, perfect: age >= 0 && time <= line2.end && Math.abs(position2 - 0.5) <= 0.21 };
}
function landFish(p, line2, ctx, base, random = Math.random) {
  const { perfect } = gauge(line2, ctx.time);
  const location = line2.aimed ? line2 : p;
  const target = p.zone === "sea" && tideAt(location) === line2.tide ? line2.tide : void 0;
  const log = p.angling ??= { best: {}, attempts: {} };
  let kind = base, reward = perfect ? 2 + (wears(p, "angler")?.power || 0) : 0;
  if (perfect && rareFish.includes(target)) {
    const n = (log.attempts[target] || 0) + 1;
    if (n >= 4 || random() < (p.sonar > 0 ? 0.5 : 0.25)) {
      kind = target;
      reward += 12;
      log.attempts[target] = 0;
    } else log.attempts[target] = n;
  }
  if (perfect && line2.aimed && p.zone === "sea" && log.best[base] && line2.reach >= 10) {
    const trophy = trophyFish.find((i) => fish[i].id === line2.spot);
    if (trophy !== void 0 && (!longCast(trophy) || line2.reach >= 12)) {
      const q = ground(trophy);
      if (Math.hypot(line2.x - q.x, line2.z - q.z) <= 1.5) {
        kind = trophy;
        reward += 10;
      }
    }
  }
  const { name, min: min7, max: max7 } = fish[kind];
  if (p.catalog) p.catalog["fish:" + kind] = true;
  const cm = min7 + Math.round((max7 - min7) * (perfect ? 0.45 + 0.55 * random() : 0.82 * random()));
  const best2 = cm > (log.best[kind] || 0);
  if (best2) log.best[kind] = cm;
  if (reward) p.inv.crystal = (p.inv.crystal || 0) + reward;
  ctx.emit?.({ type: "landed", who: p.id, zone: p.zone, x: line2.x ?? -6, z: line2.z ?? 25.36, kind, cm, perfect, best: best2 });
  const pearl = perfect && p.zone === "sea" && !!p.inv.jadeWing;
  if (pearl) p.inv.pearl = (p.inv.pearl || 0) + 1;
  const notice3 = (kind === base ? "" : "Rare \xB7 ") + name + " \xB7 " + cm + " cm" + (best2 ? " \u2605" : "") + (reward ? " \xB7 Perfect +" + reward + " crystals" : "");
  return { kind, notice: notice3 + (pearl ? " \xB7 Rainwing +1 pearl" : "") };
}

// src/relics.js
var expeditions = {
  orchid: { boss: "briar", name: "Briar Matriarch", relic: "roseheart", title: "Roseheart", power: "Recover 4 HP on each defeat of a foe.", tactic: "Roll through the gap between petal fans. Leave the blossoms before they open.", loot: "Honey and briar scales" },
  gale: { boss: "admiral", name: "The Brass Admiral", relic: "fuse", title: "Shipwright\u2019s fuse", power: "Recover a fire flask every fourth kill.", tactic: "Buy mortars from Mara. Move across the broadside lanes and attack between volleys.", loot: "Fire flasks and gold ore" },
  lagoon: { boss: "oracle", name: "The Sunken Oracle", relic: "deepEye", title: "Eye of the deep", power: "Gain 5 extra XP per kill.", tactic: "Dodge out of the vortex. Save a guard for the pulse that follows.", loot: "Moon pearls and wild essence" }
};
var guardianRelics = { ...expeditions, ...outerRewards };
var byBoss = Object.fromEntries(Object.values(guardianRelics).map((a) => [a.boss, a]));
function relicDrop(p, kind, roll = Math.random, ordinal = p.bosses[kind]) {
  const spec = byBoss[kind];
  if (!spec || p.inv[spec.relic]) return "";
  if (ordinal % 5 !== 0 && roll() >= 0.2) return "";
  p.inv[spec.relic] = 1;
  return "Rare find \xB7 " + spec.title + " \xB7 " + spec.power;
}

// src/homestead.js
var { farm, decor } = tuning;
var range = (x, z, q, r) => Math.hypot(q.x - x, q.z - z) <= r;
var own = (o, k) => typeof k === "string" && Object.hasOwn(o, k);
var count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
var designs = {
  sprinkler: { name: "Rainwheel", icon: "CloudRain", cost: { ore: 2, crystal: 4 }, detail: "Waters growing beds within " + farm.sprinkler + " m." },
  brazier: { name: "Starfire brazier", icon: "Flame", cost: { ore: 2, bramble: 1, crystal: 3 }, detail: "A bronze hearth fed by blue flame." },
  arch: { name: "Wildrose arch", icon: "Flower2", cost: { rose: 1, fir: 2, crystal: 4 }, detail: "Walk beneath its flowering branches." },
  banner: { name: "Harbor pennant", icon: "Flag", cost: { crystal: 4 }, detail: "An indigo swallowtail trimmed in gold." },
  dock: { name: "Fishing dock", icon: "Anchor", cost: { fir: 3, fish: 2, crystal: 6 }, detail: "A low boardwalk for the waterfront." },
  trophy: { name: "Guardian effigy", icon: "Trophy", cost: { raidDust: 2, shard: 1 }, detail: "A winged guardian cast from raid spoils." }
};
var supplies = {
  wardDraught: { name: "Pearl ward", icon: "Shield", cost: { turnip: 1, essence: 1 }, timer: "shield", seconds: 12, detail: "Shield against incoming damage for 12s." },
  sonarFlare: { name: "Sonar flare", icon: "Waves", cost: { fish: 1, honey: 1 }, timer: "sonar", seconds: 90, detail: "Improves your catch for 90s at sea." },
  attunement: { name: "Attunement kit", icon: "Gem", cost: { raidDust: 1, carrot: 1, ore: 1 }, timer: "charmTime", seconds: 180, detail: "Forge a charm for +10% damage against monsters for 3 min." }
};
var districts = [
  { name: "Orchard", cols: 4, rows: [[-13, 3], [-10, 3], [-7, 3], [-2, 3], [-13, 5], [-10, 5], [-7, 5], [-4, 5]] },
  { name: "North walk", cols: 4, rows: [[-13, -6], [-7, -7], [-4, -7], [4, -7], [-17, -4], [-17, -2], [12, -2], [14, -2]] },
  { name: "Quayside", cols: 4, rows: [[-8, 14], [5, 15], [8, 15], [16, 15], [-9, 19], [8, 19], [11, 19], [14, 19]] }
];
var pads = districts.flatMap((d) => d.rows.map(([x, z]) => ({ x, z, district: d.name })));
var museum = { action: "homestead", id: "museum", x: 6, z: 11, range: 2, name: "Trophy gallery" };
function reaches(pad, plot) {
  return Math.hypot(Math.max(0, Math.abs(pad.x - plot.x) - 0.88), Math.max(0, Math.abs(pad.z - plot.z) - 0.88)) <= farm.sprinkler;
}
function legalSpot(pad, kind) {
  if (!pad || !decor.types.includes(kind) || !own(designs, kind)) return false;
  if (pad.x % decor.grid || pad.z % decor.grid) return false;
  if (kind === "dock") return pad.z === 19;
  if (kind === "sprinkler") return plots.some((q) => reaches(pad, q));
  return true;
}
function blockedBy(pad, angle2, kind, x, z) {
  if (kind === "dock") return false;
  if (kind === "arch") {
    const a = angle2 * Math.PI / 180, dx = Math.cos(a) * 0.76, dz = -Math.sin(a) * 0.76;
    return range(x + dx, z + dz, pad, 0.39) || range(x - dx, z - dz, pad, 0.39);
  }
  return range(x, z, pad, kind === "banner" ? 0.49 : 0.74);
}
function collidesDecor(p, x, z) {
  if (p.zone !== "harbor") return false;
  if (Math.abs(x - museum.x) < 1.68 && Math.abs(z - 11.9) < 0.53) return true;
  const all = p.furniture;
  if (all) for (let i = 0; i < all.length; i++) {
    const q = all[i];
    if (Math.abs(q.x - x) <= 1.2 && Math.abs(q.z - z) <= 1.2 && blockedBy(q, q.angle, q.kind, x, z)) return true;
  }
  return false;
}
var creatureNames = { ray: "Moonveil ray", dolphin: "Reef dolphin", turtle: "Sea turtle", leviathan: "Leviathan" };
var foes = {
  brawler: "Brass knuckle",
  archer: "Roofbow",
  sapper: "Ash sapper",
  wolf: "Rimefang",
  wisp: "Gloam wisp",
  ray: "Moonveil ray",
  colossus: "Vaultheart",
  wyvern: "Cinderwing",
  breaker: "Riftbreaker",
  yule: "Briarhart",
  ...Object.fromEntries(Object.values(guardianRelics).map((e) => [e.boss, e.name]))
};
var relics = {
  ...Object.fromEntries(Object.entries(outports).map(([id, q]) => [id, q.name + " beacon"])),
  ...Object.fromEntries(Object.values(guardianRelics).map((e) => [e.relic, e.title])),
  kestrel: "Kestrel lantern",
  scribe: "Scribe lantern",
  aurora: "Aurora lantern",
  ironSeal: "Marshal\u2019s seal",
  feather: "Prism feather",
  crownstone: "Riftstone",
  gift: "Snowbell parcel",
  petal: "Petal Sigil",
  star: "Star Sigil",
  brass: "Brass Sigil"
};
var categories = {
  fish: fish.map((f) => f.name),
  creature: creatureNames,
  enemy: foes,
  trap: { spinner: "Startle vortex", plate: "Rune plate", rune: "Pulse stone" },
  relic: relics,
  loot: Object.fromEntries(Object.entries(prizes).flatMap(([kind, table]) => table.map((item, i) => [kind + ":" + rarities[i], item + " \xB7 " + rarities[i]])))
};
var exhibits = Object.fromEntries(tuning.catalog.flatMap((type) => Object.entries(categories[type]).map(([id, title]) => [type + ":" + id, { title, type }])));
var titles = ["", "Tidewatcher", "Curator of Echoes", "Star Archivist"];
var milestones = [5, 15, 30];
function updatePerks(p) {
  const kinds = new Set(p.furniture.map((q) => q.kind)).size;
  p.comfort = Number(kinds >= 2) + Number(kinds >= 4);
  p.museumRank = milestones.filter((n) => Object.keys(p.donated).length >= n).length;
  if (!titles.slice(0, p.museumRank + 1).includes(p.museumTitle)) p.museumTitle = "";
}
function learnFinds(p) {
  for (const [i, f] of fish.entries()) if (p.angling?.best?.[i] || p.fishBook?.includes(f.name)) p.catalog["fish:" + i] = true;
  for (const kind in foes) if (p.counts?.["kill:" + kind] || p.bosses?.[kind]) p.catalog["enemy:" + kind] = true;
  if (p.catalog["enemy:ray"]) p.catalog["creature:ray"] = true;
  for (const key2 in relics) if (p.inv?.[key2] || p.sigils?.[key2]) p.catalog["relic:" + key2] = true;
}
function shareCatalog(p, peers = []) {
  p.catalog ??= {};
  p.donated ??= {};
  for (const peer of peers) {
    if (!peer) continue;
    const source2 = { ...peer, catalog: { ...peer.catalog } };
    learnFinds(source2);
    for (const key2 in exhibits) {
      if (key2.startsWith("relic:") && Object.hasOwn(outports, key2.slice(6))) continue;
      if (source2.catalog[key2] === true) p.catalog[key2] = true;
      if (source2.catalog[key2] === true && source2.donated?.[key2] === true) p.donated[key2] = true;
    }
  }
  if (p.furniture) updatePerks(p);
  return p;
}
function initHomestead(p) {
  p.catalog ??= {};
  p.mastery ??= {};
  p.sonar = Math.min(90, countTime(p.sonar));
  p.charmTime = Math.min(180, countTime(p.charmTime));
  learnFinds(p);
  p.donated = Object.fromEntries(Object.keys(p.donated || {}).filter((k) => own(exhibits, k) && p.catalog[k] && p.donated[k] === true).map((k) => [k, true]));
  const seen = /* @__PURE__ */ new Set();
  p.furniture = (Array.isArray(p.furniture) ? p.furniture : []).filter((q) => {
    const pad = pads.findIndex((a) => a.x === q?.x && a.z === q?.z);
    if (seen.has(pad) || !legalSpot(pads[pad], q?.kind) || !Number.isInteger(q.angle) || q.angle < 0 || q.angle >= 360) return false;
    seen.add(pad);
    return true;
  });
  for (const k in crops_default) p.mastery[k] = Math.max(count(p.mastery[k]), count(p.counts["harvest:" + k]));
  for (const k of ["ore", "fir", "wild", "orchard"]) p.mastery[k] = Math.max(count(p.mastery[k]), count(p.counts["gather:" + k]));
  updatePerks(p);
}
var countTime = (n) => Number.isFinite(n) && n > 0 ? n : 0;
var stored = (kind) => "stored_" + kind;
var furnitureAt = (p, pad) => p.furniture.find((a) => a.x === pad.x && a.z === pad.z);
var hasMaterials = (p, cost2) => Object.entries(cost2).every(([k, n]) => count(p.inv[k]) >= n);
var stocked = (p, kind) => count(p.inv[stored(kind)]);
var canPlace = (p, pad, kind) => legalSpot(pad, kind) && !furnitureAt(p, pad);
function spend(p, cost2) {
  if (!hasMaterials(p, cost2)) return false;
  for (const [key2, n] of Object.entries(cost2)) p.inv[key2] -= n;
  return true;
}
function announce(p, ctx, type, msg) {
  ctx.emit?.({ type, x: p.x, z: p.z, zone: p.zone, who: p.id, to: p.id });
  return msg;
}
function homesteadAct(p, { id, item }, ctx = {}) {
  if (!(p.hp > 0) || p.travel || p.zone === "arena" || typeof item !== "string") return "Wait until you are safe.";
  const [verb, key2, deg, extra] = item.split(":");
  if (verb === "use" && own(supplies, key2)) {
    const s = supplies[key2];
    if (key2 === "sonarFlare" && p.zone !== "sea") return "Launch your skiff to use sonar.";
    if (p[s.timer] > 0) return s.name + " is already active.";
    if (!spend(p, { [key2]: 1 })) return "Craft this supply in Lumina Harbor.";
    if (key2 === "wardDraught") p.ward = null;
    p[s.timer] = s.seconds;
    return announce(p, ctx, "heal", s.name + " \xB7 " + s.seconds + "s");
  }
  if (verb === "title") {
    const choice = titles.slice(0, p.museumRank + 1);
    if (!/^\d$/.test(key2) || Number(key2) >= choice.length) return "Title not unlocked.";
    p.museumTitle = choice[key2];
    return p.museumTitle || "Title hidden";
  }
  if (p.zone !== "harbor") return "Return to Lumina Harbor to tend your homestead.";
  if (verb === "exhibit") {
    const name = item.slice(8);
    if (!own(exhibits, name) || !p.catalog[name] || p.donated[name]) return "Choose a new discovery.";
    const old = p.museumRank;
    p.donated[name] = true;
    updatePerks(p);
    if (old < p.museumRank) p.museumTitle = titles[p.museumRank];
    return announce(p, ctx, "quest", old < p.museumRank ? "Title earned \xB7 " + p.museumTitle : "On display \xB7 " + exhibits[name].title);
  }
  if (verb === "make" && own(supplies, key2)) {
    const recipe = supplies[key2];
    if (count(p.inv[key2]) >= 99) return "The supply case is full.";
    if (!spend(p, recipe.cost)) return "Gather the missing ingredients.";
    p.inv[key2] = count(p.inv[key2]) + 1;
    return announce(p, ctx, "craft", recipe.name + " packed");
  }
  const pad = Number.isInteger(id) && id >= 0 && pads[id];
  if (!pad) return "Choose a marked pad.";
  const existing = furnitureAt(p, pad);
  if (verb === "store" && existing && existing.kind === key2) {
    p.furniture.splice(p.furniture.indexOf(existing), 1);
    p.inv[stored(key2)] = stocked(p, key2) + 1;
    updatePerks(p);
    return announce(p, ctx, "craft", designs[key2].name + " packed \xB7 Reuse for free");
  }
  const angle2 = Number(deg);
  if (extra !== void 0 || !/^\d{1,3}$/.test(deg) || angle2 >= 360 || !legalSpot(pad, key2)) return "Select a design and orientation.";
  if (blockedBy(pad, angle2, key2, p.x, p.z)) return "Step off that spot first.";
  if (verb === "turn" && existing && existing.kind === key2) existing.angle = angle2;
  else if (verb === "place" && canPlace(p, pad, key2)) {
    const cost2 = stocked(p, key2) ? { [stored(key2)]: 1 } : designs[key2].cost;
    if (!spend(p, cost2)) return "Gather the missing materials.";
    p.furniture.push({ x: pad.x, z: pad.z, kind: key2, angle: angle2 });
  } else return "That pad has changed. Check the grid.";
  updatePerks(p);
  return announce(p, ctx, "craft", designs[key2].name + " \xB7 " + angle2 + "\xB0");
}
var masteryTier = (p, k) => Math.min(2, Math.floor((p.mastery?.[k] || 0) / farm.mastery));
function rate(p, bed2) {
  const dry2 = farm.min + (farm.max - farm.min) * (((bed2.days || crops_default[bed2.crop]?.days || 1) - 1) / 3) ** 2;
  const base = bed2.water ? 1.8 : !p.counts["harvest:*"] ? 1 : bed2.duration / dry2;
  return base * outfitBonus(p, "growth") * (1 + (masteryTier(p, bed2.crop) >= 1 ? 0.2 : 0) + (p.comfort ? 0.05 : 0));
}
var plotSeconds = (p, bed2) => bed2.crop ? Math.ceil((bed2.duration - bed2.age) / rate(p, bed2)) : 0;
var plotStage = (b) => !b.crop ? "Empty" : b.ready ? "Ready" : b.age < b.duration * 0.15 ? "Planted" : "Growing";
function growGarden(p, elapsed, wet, water2) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  const irrigated = p.furniture.filter((q) => q.kind === "sprinkler");
  let ready = 0;
  for (const [i, bed2] of p.plots.entries()) {
    if (!bed2.crop || bed2.ready) continue;
    if (!bed2.water && (wet || irrigated.some((q) => reaches(q, plots[i])))) water2(p, bed2);
    bed2.age = Math.min(bed2.duration, bed2.age + elapsed * rate(p, bed2));
    if (bed2.age >= bed2.duration) {
      bed2.ready = true;
      ready++;
    }
  }
  return ready;
}
function catchUpGarden(p, savedAt, now = Date.now()) {
  if (!Number.isFinite(savedAt) || savedAt <= 0 || !Number.isFinite(now) || now <= savedAt) return "";
  const dt = Math.min(farm.offline, (now - savedAt) / 1e3);
  const n = growGarden(p, dt, false, (_, b) => {
    b.water = true;
  });
  for (const k of Object.keys(p.nodeTimers)) p.nodeTimers[k] = Math.max(0, p.nodeTimers[k] - dt);
  p.savedAt = now;
  return n ? "While you were away \xB7 " + n + (n === 1 ? " crop is" : " crops are") + " ready to harvest." : "";
}

// src/data/lore/villagers.json
var villagers_default = {
  mira: {
    name: "Mira",
    role: "Homesteader",
    color: "#e4b17f",
    hat: "bonnet",
    faction: "harbor",
    gift: "rose",
    greeting: "The kettle\u2019s on. Have you found the garden by my gate?",
    tales: [
      "The little gate sticks. Lift it gently. My boy painted the latch the year he turned six.",
      "Your pillow is full of lavender. Tell me if you dream in purple.",
      "There\u2019s a line on my kitchen wall for each of the big tides. That top one? I was in a rowboat, indoors.",
      "This place is yours now. You\u2019ll find your name on the good mug."
    ],
    fight: "Draw your sword if it helps. The wards keep our little garden safe.",
    weather: "Put your boots by the stove. I\u2019ll fetch a towel.",
    night: "The kettle\u2019s still warm. I left the latch up.",
    tip: "Plant at the raised beds. A second visit with the watering can speeds things up. The well tends every row.",
    decision: {
      question: "The ferry is bringing a family tonight. Where would you put them?",
      answers: [
        {
          text: "Give them my room",
          reply: "I\u2019ll turn down the quilt and leave you the blue chair by the fire.",
          gift: "carrotSeed"
        },
        {
          text: "Warm up the chalet",
          reply: "I\u2019ll ask the children to hang a stocking for each one.",
          gift: "fir"
        }
      ]
    }
  },
  pipkin: {
    name: "Pipkin",
    role: "Seed counter",
    color: "#9eca76",
    hat: "straw",
    faction: "harbor",
    gift: "pea",
    greeting: "Turnips on the left, tomatoes on the right. Mind the sleeping cat.",
    tales: [
      "I saved you the crooked row. Straight rows make the snails too confident.",
      "Seeds keep a promise even if you forget a day. No crop withers here.",
      "I\u2019ve planted a sundial in radishes. Ask me the time next spring.",
      "I put aside the seed packet with the nicest drawing. It\u2019s a tiny portrait of us."
    ],
    fight: "If you\u2019re off to the Citadel, save a turnip for a tonic.",
    weather: "Seed packets go inside your coat in this weather.",
    night: "The cat has appointed herself night watchman.",
    tip: "Each guardian wakes a rare seed at the market. Your ordinary turnip always has a free refill if you run out.",
    decision: {
      question: "We have one empty bed left at the school. What should we grow?",
      answers: [
        {
          text: "A row of red radishes",
          reply: "They\u2019ll be ready by the first picnic. You should come.",
          gift: "radishSeed"
        },
        {
          text: "A pumpkin big enough for a boat",
          reply: "I\u2019ve always wanted to see a pumpkin with a sail.",
          gift: "pumpkinSeed"
        }
      ]
    }
  },
  clove: {
    name: "Clove",
    role: "Caf\xE9",
    color: "#d3857a",
    hat: "chef",
    faction: "frost",
    gift: "tomato",
    greeting: "Grab an apron. What\u2019s in that basket?",
    tales: [
      "A gull once stole my best pastry. Every morning he comes in, looks at the menu and leaves.",
      "I judge a good stew by how long the room stays quiet after the first spoonful.",
      "I keep the cracked cups. Each one whistles a different note when you pour.",
      "I named the table by the window after you. Pull up a chair."
    ],
    fight: "Take some chowder. A warm meal makes every strike count.",
    weather: "Today\u2019s soup is whatever the storm blew in.",
    night: "There\u2019s a late table by the fire.",
    tip: "Fish and a turnip make chowder. Eat it before boarding for a minute of stronger attacks.",
    decision: {
      question: "The rescue crew gets one more supper before they sail. What goes on the menu?",
      answers: [
        {
          text: "Grill lake fish",
          reply: "I\u2019ll wrap each one in a leaf so they can eat on the way.",
          gift: "fish"
        },
        {
          text: "Serve something sweet",
          reply: "I\u2019ll bake the names of their ships into the crust.",
          gift: "honey"
        }
      ]
    }
  },
  flint: {
    name: "Flint",
    role: "Forge",
    color: "#a9bfd6",
    hat: "cap",
    faction: "ember",
    gift: "ore",
    greeting: "Set your tools on the bench. I\u2019ll get the fire going.",
    tales: [
      "Hear that little ping? Moonstone sings as it cools. My apprentice thinks I\u2019m humming.",
      "I mend kettles on Thursdays. Most of them just miss their lids.",
      "A ship\u2019s nail has a hard life. Hot birth, cold feet, years of travel.",
      "I stamped a bell on your tools. I\u2019ll know my work when your grandkids bring them back."
    ],
    fight: "Easy on the blade. Let me fit you a better binding.",
    weather: "Rain on hot iron sounds just like my mother frying onions.",
    night: "One more horseshoe before I bank the coals.",
    tip: "Mine the Lumen vein by the market. Add a carrot and crystals for a permanent copper binding.",
    decision: {
      question: "My apprentice made a bell that only rings underwater. What use is that?",
      answers: [
        {
          text: "Call the divers home",
          reply: "I\u2019ve been sending the child out for more coal. I ought to be listening.",
          gift: "ore"
        },
        {
          text: "Ask the fish to supper",
          reply: "You\u2019ve given me an idea for a lure. Here, try the prototype.",
          gift: "fish"
        }
      ]
    }
  },
  lark: {
    name: "Lark",
    role: "Mayor",
    color: "#bd86cb",
    hat: "crown",
    faction: "harbor",
    gift: "turnip",
    greeting: "Come on up the steps. I\u2019ve got the market list right here.",
    tales: [
      "I ask every new neighbor the same question. Do you prefer a parade with or without ducks?",
      "The council moved to the orchard. We get more done when our mouths are full.",
      "In this town we measure distance in pies. The ferry is half a pie from here.",
      "If you ever need a witness, a ribbon cut, or a second spoon, you know where to find me."
    ],
    fight: "No duels in the village. The ducks have complained.",
    weather: "The parade will proceed with umbrellas.",
    night: "Council adjourned when the owls began voting.",
    tip: "Bring guardian shards home for harbor projects. The first improves crops, the next foraging and the last fishing.",
    decision: {
      question: "Should the lantern parade include ducks?",
      answers: [
        {
          text: "Give them the front row",
          reply: "Excellent. I\u2019ve already stitched tiny sashes.",
          gift: "peaSeed"
        },
        {
          text: "Save them seats on the ferry",
          reply: "The captain will be delighted. I\u2019ll order little life jackets.",
          gift: "lettuceSeed"
        }
      ]
    }
  },
  finch: {
    name: "Finch",
    role: "Harbor tackle",
    color: "#488cae",
    hat: "sailor",
    faction: "ember",
    gift: "fish",
    greeting: "A spool of line, a new oar, or just a fishing story?",
    tales: [
      "Red float, black stripe. That\u2019s my missing tackle. The fish seem to collect it.",
      "Cast into the quiet patch beside the pier. The daring ones swim right up to your shoes.",
      "There\u2019s a letter behind every stamp in my tackle box. I\u2019m waiting to have something nice to write back.",
      "I sent my first letter home. I wrote about the day you turned up."
    ],
    fight: "The southern dock is warded. Ready your gear there before heading inland.",
    weather: "Silver ripples under the rain mean the fish are feeding.",
    night: "Follow the lamp at the end of the pier.",
    tip: "Cast at the west pier. Wait for a bite and reel before the line goes slack. Every fourth catch brings a pearl.",
    decision: {
      question: "My brother left me a map with one corner torn away. Should I trust it?",
      answers: [
        {
          text: "Compare it with the stars",
          reply: "I\u2019ll take it to Ivo tonight. He can find anything by moonlight.",
          gift: "essence"
        },
        {
          text: "Ask the old ferry crew",
          reply: "They\u2019d know the course by the taste of the spray.",
          gift: "fish"
        }
      ]
    }
  },
  rosie: {
    name: "Rosie",
    role: "Orchard keeper",
    color: "#cc7169",
    hat: "flower",
    faction: "frost",
    gift: "apple",
    greeting: "Here for the orchard? Look for the apple tree by the old path.",
    tales: [
      "The bees follow the lunch bell. They\u2019re punctual about dessert.",
      "A storm took half the old apple tree. The other half bears twice as much fruit.",
      "Petal Isle has three seasons. Blossom, pie, and waiting.",
      "The bees have learned your footstep. See how they leave a little path?"
    ],
    fight: "Watch the snowfield. It looks so gentle until the wolves come.",
    weather: "The bees stay dry inside the tree. Clever things.",
    night: "My apples shine like little moons from here.",
    tip: "The apple grove yields honey as well as fruit. The berries grow farther west.",
    decision: {
      question: "The apple tree split in the storm. Should I cut it down?",
      answers: [
        {
          text: "Save the living half",
          reply: "I\u2019ll prop the trunk against the wall and put a bench in the shade.",
          gift: "apple"
        },
        {
          text: "Take cuttings for the neighbors",
          reply: "One tree in every garden. We\u2019ll need a bigger cider press.",
          gift: "honey"
        }
      ]
    }
  },
  pearl: {
    name: "Pearl",
    role: "Lightkeeper",
    color: "#8cd5e9",
    hat: "hood",
    faction: "caldera",
    gift: "pearl",
    greeting: "Step out of the wind. Can you see the beacon from here?",
    tales: [
      "I polish the lamp on foggy days. That way someone always knows I\u2019m awake.",
      "The tide leaves presents in the pools. Today I found one left shoe and a tiny blue teacup.",
      "A deep-water fish will always pull twice. Once for itself, once for the tale you\u2019ll tell.",
      "On the way home, look back. Three flashes mean I\u2019m glad you came."
    ],
    fight: "A wing casts a shadow just before it dives. Move as the warning fills.",
    weather: "One flash for rain, two for fog. I\u2019ve almost run out of flashes.",
    night: "The lens is turning. See it paint the waves?",
    tip: "The Caldera has two guardians. Each leaves its own trophy and seed.",
    decision: {
      question: "Two bells mean fog, three mean trouble. What should four mean?",
      answers: [
        {
          text: "Everyone made it home",
          reply: "I\u2019ll stay up late tonight in case I get to ring them.",
          gift: "bramble"
        },
        {
          text: "Make room at the table",
          reply: "Good. People can always find one extra chair.",
          gift: "turnipSeed"
        }
      ]
    }
  },
  ivo: {
    name: "Ivo",
    role: "Moon gardener",
    color: "#9584d0",
    hat: "wizard",
    faction: "caldera",
    gift: "lily",
    greeting: "Walk softly. The seedlings are still asleep.",
    tales: [
      "I draw maps for moths. They only ever ask where the moon is.",
      "The mushroom ring moves a little every winter. I leave its old address on a sign.",
      "We once grew a lily so bright the owls put themselves to bed.",
      "That patch of moonlight beside the door is yours. Nobody else may stand in it."
    ],
    fight: "I hear the stones singing in your blade.",
    weather: "Every drop makes a ring. So does every tremor.",
    night: "The moon is up. Shall we count its gardeners?",
    tip: "Winter gifts grow from guardian seeds. Watch for a parcel when the Frostpine guardian falls.",
    decision: {
      question: "If a moth could make one wish, what would it ask for?",
      answers: [
        {
          text: "A closer moon",
          reply: "I\u2019ll put a mirror in the orchard and invite it over.",
          gift: "lilySeed"
        },
        {
          text: "A darker night",
          reply: "I\u2019ll leave my lamp unlit tonight and listen for wings.",
          gift: "berrySeed"
        }
      ]
    }
  }
};

// src/data/lore/accord.json
var accord_default = {
  title: "The Lumina Crystal Accord",
  history: [
    "For eighty winters the orchard families heated their greenhouses with blue shards gathered after the tide. At the first thaw they buried every spent crystal under a fruit tree. Children called it paying the roots.",
    "When Emberblast dug below the sea floor, it found a second vein. Void-Crystal remembers sound. The first powder charge rang for three days. The last one taught the stone to repeat it.",
    "Nine bells answered across the water. A furnace walked out of the Citadel on iron legs. A winged thing rose through the glass roof of the Caldera, and every sled bell on Snowbell Reach began to toll.",
    "The night the beacon went dark, Finch rowed four strangers into Honeybell Harbor. They signed the Accord on a sailcloth table. A lamp for every crossing. A tree for every mine. No locked door during a winter storm.",
    "The original sail hangs in Stonewake Manor. One line remains blank. Lark keeps a pen ready for the first person to bring all four voices home.",
    "When Lark turned the sail over, the salt had dried into a second chart. Three small islands appeared in the seams. The first was embroidered in a strand of living root.",
    "The clock in Galehaven loses a quarter of an hour each time the Admiral rings the bell. Fleets sink. Towers fall. Then masons wake with clean hands beside walls they swear they saw come down.",
    "In the Starling Depths, children once fed their secrets to the moon rays. The Oracle knows every one. Bring back the three sigils to read what the children left for the sailors above."
  ],
  factions: [
    { id: "harbor", name: "Harbor Crafters", detail: "Keep the seed library open and feed the ferry crews. Our sign is a white turnip stamped into beeswax." },
    { id: "ember", name: "Emberblast Demolition Guild", detail: "The last powder crew stayed to pull families out of the western quarter. We mark every safe threshold with three white nails." },
    { id: "caldera", name: "Caldera Wardens", detail: "We map the faults by ear. A chord means stable ground. A single high note means run." },
    { id: "frost", name: "Frostpine Rangers", detail: "One ranger breaks the trail. A second walks it backward, checking that every cabin has smoke above it." }
  ],
  bosses: {
    rimelord: "An ice chime rang on the quay this morning. The northern road is open again.",
    cinderlord: "The glassblowers can work at night again. They sent a bottle the color of a sunset.",
    fallslord: "Rainwing folded her wings over the valley. Our bamboo shoots grew a handspan overnight.",
    solarlord: "Yesterday the court sent us a coin. It is still warm to the touch.",
    orbitlord: "The observatory found a new star above the harbor. You can see it in the well at noon.",
    briar: "Mira found fresh petals inside a sealed jar of honey. She is keeping one for the Matriarch\u2019s return.",
    admiral: "The Admiralty struck our names from the ship\u2019s register. Mara says that makes us free to sail.",
    oracle: "Every mirror in the inn shows a staircase leading down into blue water. Nobody knows where it ends.",
    colossus: "The Citadel\u2019s bells are quiet. I can hear a blackbird nesting in the furnace.",
    wyvern: "A blue feather washed up this morning. The little ones pass it around to see their faces in it.",
    breaker: "The tremors stopped. Last night the cups stayed on their hooks for the first time all winter.",
    yule: "Snowbell sent a sleigh full of letters. One envelope was addressed simply to Whoever Lit the Lamps."
  }
};

// src/data/lore/templates.js
var templates = {
  "brawler": {
    "hp": 66,
    "damage": 12,
    "basis": "animated-armor"
  },
  "archer": {
    "hp": 47,
    "damage": 11,
    "basis": "bandit"
  },
  "sapper": {
    "hp": 47,
    "damage": 11,
    "basis": "hobgoblin"
  },
  "wisp": {
    "hp": 56,
    "damage": 11,
    "basis": "ice-mephit"
  },
  "wolf": {
    "hp": 47,
    "damage": 13,
    "basis": "wolf"
  },
  "colossus": {
    "hp": 383,
    "damage": 23,
    "basis": "iron-golem"
  },
  "wyvern": {
    "hp": 253,
    "damage": 19,
    "basis": "wyvern"
  },
  "breaker": {
    "hp": 274,
    "damage": 20,
    "basis": "earth-elemental"
  },
  "yule": {
    "hp": 289,
    "damage": 22,
    "basis": "frost-giant"
  }
};
var elements = {
  "bomb": {
    "element": "fire",
    "power": 28,
    "radius": 4,
    "basis": "fireball"
  },
  "frost": {
    "element": "cold",
    "power": 4,
    "radius": 0,
    "basis": "ray-of-frost"
  },
  "wave": {
    "element": "thunder",
    "power": 9,
    "radius": 3,
    "basis": "thunderwave"
  }
};
var itemRules = {
  "potion": {
    "rarity": "Common",
    "strength": 40
  },
  "sword": {
    "basePrice": 15,
    "bonus": 4
  },
  "bomb": {
    "basePrice": 10
  }
};

// src/data/lore/produce.js
var path = (d, fill, stroke = "none", width2 = 2) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width2}"/>`;
var line = (d, color, width2 = 2) => path(d, "none", color, width2);
var oval = (x, y, rx, ry, color, stroke = "none", width2 = 2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" stroke="${stroke}" stroke-width="${width2}"/>`;
var dot = (x, y, r, c, s, w) => oval(x, y, r, r, c, s, w);
var group = (t, art) => `<g transform="${t}">${art}</g>`;
var place = (x, y, angle2, scale, art) => group(`translate(${x} ${y}) rotate(${angle2}) scale(${scale})`, art);
var repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
var fig = /* @__PURE__ */ Object.create(null);
var cream = "#fff8c8";
var ink = "#203442";
var wood = "#693a31";
var pine = "#164e3d";
var leaf = "#82d343";
var sun = "#ffc54b";
var sprig = (x, y, angle2 = 0, scale = 1, top = leaf, base = "#2d9856") => place(
  x,
  y,
  angle2,
  scale,
  path("M0 0Q-16-9 0-24Q15-7 0 0Z", top, pine, 1.8) + path("M0-22Q12-7 0-1Q-2-10 0-22", base) + line("M0 0Q-3-7-1-13", "#d4ed75", 1.5)
);
var star = (x, y, s = 1, c = cream) => place(x, y, 0, s, path("M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7Z", c));
var greens = sprig(32, 27, -56, 1.1, "#78c13e") + sprig(32, 27, -8) + sprig(32, 27, 47, 1.2, "#b0e250");
var glint = line("M19 33Q21 28 26 28", "#fff", 3) + dot(17, 38, 1.6, "#fff");
var calyx = path("M32 20Q22 12 12 18L23 23L18 29L31 25L39 31L39 24L52 22Q46 16 36 18L39 9L33 8Z", leaf, pine) + line("M22 20L31 22L36 13", "#d9ef75", 2);
fig.turnip = greens + path("M29 54C4 48 7 24 26 22C56 18 62 45 38 54L32 61Z", "#fff3d5", "#633974") + path("M14 42Q31 58 49 35Q49 46 36 52L32 59L31 53Q19 50 14 42", "#dabbdc") + path("M12 36C15 18 46 17 51 34Q41 38 33 33Q27 38 22 35Q18 40 12 36", "#c489d8") + glint;
fig.carrot = place(32, 32, 36, 1, group(
  "translate(-32 -32)",
  sprig(32, 23, -49, 0.94) + sprig(31, 24, 41, 0.89) + sprig(32, 22, 0, 1, "#d4ef5d") + path("M18 28Q16 18 32 19Q49 19 46 30Q41 56 31 65Q24 63 18 28", "#ff9728", wood) + path("M37 21Q50 22 40 46L31 62Q34 50 37 21", "#ef5b1e") + line("M22 32L28 33M36 40L42 39M25 49L30 50", "#ac4b26", 2) + line("M23 27L27 24M27 38L29 44", cream, 2.8)
));
fig.pea = path("M6 52Q5 16 45 11Q56 12 56 21Q56 55 10 55Z", "#309551", pine) + [[17, 42], [27, 30], [41, 22]].map(([x, y]) => dot(x, y, 10, "#bfde3d", "#377844") + dot(x - 2, y - 2, 7, "#d6ef55") + oval(x - 3, y - 4, 3, 2, cream)).join("") + path("M4 55C36 42 43 27 51 12Q60 48 16 55Z", leaf, pine) + line("M12 53Q33 45 43 33", "#e3f77a", 2) + path("M41 9L50 12Q54 2 60 5L56 15L58 24L48 19Z", "#3ca15b", pine);
fig.tomato = path("M30 19C3 10-4 49 22 55Q31 59 40 55C68 53 64 11 37 19Z", "#ff5345", "#802736") + path("M14 45C36 56 55 43 52 25C69 43 42 66 14 45", "#cb293d") + path("M10 40Q7 24 26 24Q13 31 16 47", "#ff7955") + line("M14 37Q14 31 19 29", "#ffc58e", 4) + calyx;
fig.melon = line("M34 17Q33 7 44 6Q55 5 53 12Q51 17 45 13", leaf, 4) + dot(32, 36, 24, "#65cd8b", pine, 2.4) + path("M9 33Q12 16 31 13Q9 32 26 58Q13 54 9 39Q9 50 24 52Q4 27 29 14Q11 20 9 33M32 13Q17 33 35 59Q24 31 38 14Q45 37 41 56Q54 39 38 14Q54 22 52 47Q68 21 32 13", "#248066") + line("M18 26Q20 22 24 20", "#deffaf", 3) + dot(16, 32, 1.6, "#fff");
fig.pumpkin = path("M28 25Q33 12 22 9L30 5Q40 5 39 25Z", "#8fbd42", pine) + oval(20, 37, 15, 19, "#ff9021", wood) + oval(44, 37, 15, 19, "#f58026", wood) + oval(32, 38, 14, 21, "#ffb130", "#b45326") + path("M36 20Q56 40 32 58Q42 45 36 20M56 28Q65 51 44 55Q55 49 56 28", "#e96324") + line("M24 38Q24 29 29 25M11 36Q11 29 16 25", cream, 3);
fig.rose = sprig(32, 58, -63, 1.2) + sprig(31, 56, 63, 1.2) + path("M32 52Q8 51 8 28Q9 9 18 14Q27 1 45 10Q56 11 56 27Q57 50 32 52", "#fd7396", "#7e254d") + path("M17 14Q33 6 46 22Q44 36 30 33Q17 31 17 14", "#ef3467", "#ab2756") + path("M15 13Q28 6 40 21Q29 12 26 22Q25 30 37 28Q23 37 15 13", "#ffb0bf") + path("M10 18Q13 31 39 35L33 49Q5 44 10 18", "#ff5476") + path("M53 15C52 39 22 22 23 49Q52 56 55 26Z", "#c32055") + line("M23 46Q24 36 38 33Q51 31 53 22", "#ffa1ae", 3);
var blue = (x, y) => dot(x, y, 13, "#5750b5", "#302466") + dot(x - 2, y - 3, 10, "#8485f5") + path(`M${x} ${y - 8}l2 4 4 1-4 2-1 4-3-4-4 1 2-4-2-4 4 2Z`, "#3f3d96") + dot(x - 7, y - 6, 2, "#ceeeff");
fig.berry = sprig(31, 26, -52, 1.2) + sprig(34, 25, 44, 1.25) + blue(42, 28) + blue(19, 34) + blue(36, 46) + star(12, 14, 0.7);
fig.lily = sprig(33, 58, -69, 1.2, "#48cab2") + sprig(31, 58, 69, 1.2, "#75e187") + [-51, 51, 0, -28, 28].map((a) => place(32, 51, a, 0.86, path("M0 0Q-15-11 0-44Q16-15 0 0", "#b0f6ff", "#286c94") + path("M0 0Q-6-8 0-32Q0-16 7-16Q8-7 0 0", "#61c4ef") + line("M-4-22L-2-30", "#fff", 2.6))).join("") + line("M26 26L32 43L38 26M32 41V23", "#df8419") + dot(32, 22, 3.3, sun) + dot(26, 27, 3, sun) + dot(38, 27, 3, sun);
fig.radish = group("rotate(23 32 32)", greens + path("M27 54C7 45 9 23 29 22C53 20 57 41 38 52L33 63Z", "#ffedf0", "#872845") + path("M20 47C4 28 29 16 43 27Q54 35 41 48Q34 43 28 47Q24 44 20 47", "#f84468") + path("M40 26Q53 36 41 48L33 44Q43 40 40 26", "#bf2554") + glint);
function cabbage(purple) {
  const [edge, low, high, tip] = purple ? ["#472966", "#7946a8", "#bf87df", "#ffc8ed"] : [pine, "#47a447", "#9bdd49", "#edfa83"];
  return dot(32, 30, 22, high, edge) + [-52, 52, 0].map((a) => place(
    32,
    54,
    a,
    1,
    path("M0 3Q-16-2-16-19Q-24-29-13-34Q-9-46 0-40Q9-46 13-34Q24-29 16-19Q16-2 0 3", low, edge) + path("M-14-21Q-21-29-11-32Q-8-44 0-37Q8-43 11-32Q19-29 13-21L7-13L-2-18L-8-13Z", high) + line("M0 0V-26M-10-22L0-13L11-24", tip, 2.8)
  )).join("");
}
fig.lettuce = group("translate(6 6) scale(.81)", cabbage(false));
fig.cabbage = group("translate(6 6) scale(.81)", cabbage(true));
fig.corn = group(
  "rotate(28 32 32)",
  path("M32 3Q50 3 44 48L32 56L20 47Q15 3 32 3", "#e79016", wood) + repeat(6, (i) => repeat(3, (j) => oval(24 + j * 7, 11 + i * 6.6 + (j === 1 ? -2 : 0), 3.4, 3, j === 2 ? sun : "#ffea72"))) + path("M32 61Q11 58 15 42Q16 33 8 24Q29 29 35 57Z", leaf, pine) + path("M30 59Q27 33 55 21Q48 31 47 42Q46 55 30 59Z", "#51b868", pine) + line("M32 56Q34 45 43 36M26 49L20 38", "#d7ef74", 2.8)
);
fig.pepper = path("M7 56C25 47 17 21 35 18Q52 14 54 29C55 49 23 61 7 59Z", "#fe4a31", "#7c2340") + path("M10 57Q40 50 49 23Q63 44 24 56Z", "#c6243b") + line("M23 44Q26 39 27 34M29 29L31 27", "#ffcd89", 3) + path("M29 18Q39 12 45 16Q45 4 57 5L57 11Q49 10 50 20L56 26L45 24L40 29L39 23Z", leaf, pine);
fig.beet = group(
  "rotate(-16 32 32)",
  greens + line("M20 13L32 27L49 10M32 27L30 9", "#c23163", 2.5) + path("M31 54C4 44 11 21 27 22Q33 22 43 24C60 32 45 47 36 54L40 62Z", "#ad225d", "#5c1b4c") + path("M15 38Q13 23 31 23Q49 22 48 37Q39 51 15 38", "#db3671") + line("M22 31L27 28M16 36L23 37M42 42L47 40", "#fc92ac", 3)
);
fig.squash = path("M37 17Q33 10 37 5L47 7Q43 13 46 18Z", "#acc73c", pine) + path("M28 22C32 9 55 11 51 27Q47 31 46 42C44 67 4 61 11 39C14 30 23 34 28 22Z", "#ffda50", wood) + path("M47 17Q54 20 46 33L44 45Q37 62 16 52Q37 53 39 39Q40 28 47 17", "#fc9832") + line("M15 43Q16 37 22 36M32 23L36 19", cream, 3);
fig.leek = group(
  "translate(3 3) scale(.91) rotate(34 32 32)",
  path("M25 49L20 61M29 49L28 63M35 49L36 61M38 49L44 59", "none", "#f9d585", 3) + path("M24 54Q25 30 10 11L19 8L27 19L25 2L36 2L37 21L45 5L55 9Q39 31 39 54Z", "#75cc59", pine) + path("M13 12L18 10Q34 29 32 37Q22 21 13 12M34 38L47 7L53 10Q41 25 37 43Z", "#349660") + path("M25 53Q25 38 21 28L30 34L35 25L38 29L38 53Z", "#f9fabb") + line("M29 50L28 40M30 6L31 21", "#fff", 3)
);
fig.strawberry = path("M30 19C5 10-2 37 29 58Q35 63 49 45C69 17 44 13 30 19Z", "#fa3e54", "#75233b") + path("M51 23Q52 39 23 52L31 58Q60 41 51 23", "#c62247") + [[15, 30], [24, 33], [33, 32], [43, 32], [20, 40], [29, 41], [39, 40], [32, 49]].map(([x, y]) => oval(x, y, 1.5, 2.4, cream)).join("") + calyx;
fig.sunflower = sprig(32, 59, -70, 1.15) + sprig(32, 59, 70, 1.19) + repeat(12, (i) => place(32, 29, i * 30, 1, path("M0-5Q-13-17 0-27Q13-18 0-5", i % 2 ? "#ffdf43" : sun, "#c67a13", 1.5))) + dot(32, 29, 14, "#824122", "#672d2e") + dot(30, 27, 11, "#a15524") + repeat(7, (i) => place(32, 29, i * 51, 1, dot(0, 8, 1.9, "#ef9b38"))) + dot(31, 28, 3, "#f2b645");
fig.lavender = [-30, 30, 0].map((a) => place(
  32,
  59,
  a,
  a ? 0.86 : 1,
  line("M0 0V-44", "#b6d562", 3) + sprig(0, -3, a || 52, 0.75) + repeat(4, (i) => [-1, 1].map((j) => place(0, -17 - i * 7, j * 46, 1, oval(0, -7, 5, 8, i % 2 ? "#bb8afa" : "#9760dc", "#512969", 1.5) + oval(-1, -10, 2, 3, "#edd6ff"))).join("")) + oval(0, -48, 5, 8, "#dfa4fb", "#512969", 1.5)
)).join("") + line("M27 53L37 53", sun, 4);
fig.pineapple = [-56, 56, -26, 26, 0].map((a) => place(32, 29, a, 1, path("M0 0Q-9-10 0-27Q11-12 0 0", a < 0 ? "#99d14d" : "#49b364", pine))).join("") + oval(32, 41, 18, 20, "#ffa42e", wood) + oval(29, 38, 14, 16, "#ffdd50") + line("M15 42L30 24M19 53L42 26M28 59L48 37M15 36L36 59M23 26L46 52M35 24L49 42", "#d36d1c") + line("M21 33L25 29M20 42L23 39", cream, 3);
fig.orchid = sprig(31, 60, -63, 1) + sprig(33, 60, 63, 1) + [0, -142, 142, -68, 68].map((a) => place(
  32,
  30,
  a,
  1,
  path("M0 2C-9 1-20-21-6-25Q-1-28 6-25C20-22 10 0 0 2", "#ffaeec", "#873972") + path("M0 2Q-9-7-7-19Q-4-13 0-17Q3-14 8-20Q8-5 0 2", "#ef66bf")
)).join("") + path("M32 25L44 24L39 33Q46 48 32 46Q18 48 25 33L20 24Z", "#ae2863", "#781252") + dot(32, 34, 6, sun) + star(32, 32);
fig.starfruit = group(
  "rotate(12 32 32)",
  path("M32 4Q36 5 41 20L59 22Q63 23 58 29L46 40L50 55Q51 61 45 58L32 50L15 58Q12 59 14 51L17 39L5 28Q1 22 7 22L23 20Z", "#feaf28", wood) + path("M32 7L40 23L59 24L43 36L47 54L32 45L16 54L21 36L5 24L25 23Z", "#ffec54") + path("M32 8L34 29L57 24L37 34L47 53L32 37L17 53L27 34L7 24L30 29Z", "#ffbf34") + star(32, 32, 1.3, "#fff9ae")
) + star(11, 12, 0.97) + star(54, 47, 0.88);
var bell = path("M0 0C-9 0-14 11-11 21L-5 18L0 25L6 18L12 21Q12 0 0 0", "#d9f8ff", "#26708c") + path("M0 2L-5 16L0 22L5 16Z", "#8ddfe6") + oval(0, 0, 5, 4, "#72d399", pine);
fig.snowdrop = line("M28 58Q36 18 21 13Q12 9 10 22M30 58Q34-7 48 13L51 23", "#8adc87", 4) + sprig(29, 59, -59, 1.02, "#71deb4") + sprig(30, 59, 49, 1.08, "#83d997") + place(13, 20, -13, 0.9, bell) + place(50, 18, 11, 1, bell) + star(32, 7, 0.64);
fig.garden = path("M4 40L24 30L60 40L60 49L39 61L4 51Z", "#af6238", wood) + path("M39 50L60 40L60 49L39 61Z", "#77422b") + path("M4 40L24 27L60 39L39 51Z", "#653729", "#ecaf61", 4) + line("M32 40Q29 20 40 19", pine, 6) + line("M32 40Q29 20 40 19", "#aadc49", 3) + sprig(31, 31, -49, 1.23) + sprig(31, 28, 50, 1.47, "#bfeb5c") + dot(22, 40, 2.3, "#d7864c") + dot(42, 42, 2.1, "#d7864c");
fig.pail = line("M9 28Q8 5 31 5Q57 6 55 28", ink, 7) + line("M9 28Q8 5 31 5Q57 6 55 28", "#ffcd61", 4) + path("M8 23L55 23L49 53Q33 64 15 53Z", "#50ccdb", "#184968") + path("M40 31L53 25L48 52Q42 56 35 56Z", "#298eb8") + oval(32, 23, 25, 9, "#16628f", "#19496a", 3) + oval(32, 26, 22, 5, "#73ecff") + oval(32, 23, 25, 9, "none", "#bdfff5", 3) + path("M32 36Q19 51 32 53Q44 51 32 36", cream) + line("M17 35L20 48M17 25L24 24", "#edfffa", 3);
var handle = "M12 34Q15 4 32 4Q49 4 52 34";
fig.basket = line(handle, wood, 7) + line(handle, "#f6bc58", 4) + dot(20, 29, 11, "#ef5035", wood) + sprig(23, 20, -48, 0.7) + dot(44, 28, 11, "#fab22f", wood) + sprig(43, 19, 40, 0.75) + dot(33, 30, 9, leaf, pine) + path("M7 33L57 33L49 54Q31 63 15 54Z", "#e4953c", wood) + line("M12 43Q32 49 52 43M13 50Q32 56 50 50M23 37L25 57M41 37L39 57", "#9d522d", 3) + line("M15 40L20 41M28 42L34 42M19 48L21 48M29 50L34 50", cream, 2.5) + line("M7 33Q33 38 57 33", wood, 9) + line("M7 33Q33 38 57 33", "#ffce66", 5);
fig.seeds = group(
  "rotate(-14 32 32)",
  path("M11 6H51V56H11Z", "#ffde90", wood) + path("M12 8H50V17H12ZM12 47H50V55H12Z", "#de7d32") + line("M15 11H47M16 50H46", cream, 2) + dot(31, 32, 13.5, cream, "#e4ad4c") + sprig(31, 35, -55, 0.59) + sprig(30, 35, 50, 0.68) + line("M31 36V41", pine)
) + oval(46, 52, 8, 6, "#c8944e", wood) + place(54, 43, 28, 1, oval(0, 0, 5, 8, "#f0bd65", wood) + oval(-1, -2, 2, 3, cream));
fig.sunrise = repeat(7, (i) => place(32, 36, i * 30 - 90, 1, line("M0-23V-29", sun, 4))) + dot(32, 36, 17, sun, "#c7692d") + dot(30, 33, 13, "#ffec7d") + path("M5 38Q21 33 31 38Q41 43 59 38L53 47Q34 64 10 47Z", "#288daa", ink) + line("M6 37Q20 32 32 37Q48 43 58 37M11 46L20 45M43 48L52 46", "#8ef1ea", 3) + line("M23 41H37M27 47H41M28 52H34", cream, 3) + star(27, 27, 0.79, "white");
fig.album = group(
  "rotate(-10 32 32)",
  path("M12 9Q12 5 20 5H53V56H19Q12 56 12 51Z", "#1c7874", ink, 3) + path("M19 47H52V55H17Q11 51 19 47Z", cream, "#864c35") + path("M13 9L22 6V45L13 48Z", "#745338") + line("M13 16L22 14M13 37L22 35M24 7V44", sun, 3) + path("M37 10L49 24L37 39L25 24Z", "#125350", "#f2c25d") + star(37, 24, 1.42) + path("M33 50H43V61L38 57L33 61Z", "#f34b44", wood, 1.5)
);
fig.boat = line("M32 5V40", wood, 4) + path("M32 4L46 8L32 13Z", "#ff6251", wood, 1.6) + path("M28 8L7 34L28 32Z", "#fcffed", "#427791") + path("M35 12Q48 15 55 35L35 32Z", "#ffbf48", wood) + path("M35 14Q45 18 47 26L35 23Z", "#ff7353") + path("M4 37Q31 41 60 36L48 51L16 51Z", "#954633", wood) + line("M7 39Q32 43 57 38", "#ffd574", 4) + line("M13 49Q21 54 31 49Q42 55 51 49", "#39afcb", 7) + line("M8 49Q21 55 31 49Q42 55 55 49M23 58Q33 55 43 58", "#a2ffff", 3);
fig.compass = dot(32, 8, 6, "#573c31", sun, 3) + dot(32, 35, 26, "#d48534", wood) + dot(32, 33, 24, "#ffdf83") + dot(32, 34, 20, "#135173", wood) + dot(32, 34, 16, "#1e767f") + repeat(8, (i) => place(32, 34, i * 45, 1, line("M0-18V-14", cream, 2.4))) + place(32, 34, 31, 1, path("M0-23L8 0L0 23L-8 0Z", "#fff6d8", ink) + path("M0-21L7 0H-7Z", "#fd5e47") + path("M0-21L7 0L0 21Z", "#30173649") + dot(0, 0, 4, sun, wood)) + star(13, 17, 0.65);
fig.boot = path("M25 9H53L47 37L51 50Q51 59 41 58H13Q1 58 5 46Q6 38 17 38L26 32Z", "#d96b31", wood) + path("M36 15H51L46 38L49 50H38Q42 37 36 15", "#a44b2d") + path("M21 6L56 6L54 17L22 16Z", "#fcb638", wood) + path("M5 49L32 49L38 46L50 46L52 55L49 59H37L33 56L28 59H10Q4 59 5 49Z", "#473537", ink) + line("M10 45Q14 40 20 41M28 21L34 24M27 28L34 31", cream, 3) + star(42, 25, 0.75, sun);

// ../vale/shoreBook.js
var shore = (name, region, level, xp, gold, trophy, shape, color, rare2, chance, resource, power, lore, tactic) => ({
  name,
  region,
  level,
  xp,
  gold,
  trophy,
  shape,
  color,
  rare: rare2,
  chance,
  lore,
  tactic,
  shores: true,
  resource,
  power
});
var shoreBook = {
  stag: shore(
    "Briarhart of Dawnwell",
    "Dawnwell Vale",
    1,
    45,
    15,
    "Verdant bell",
    "horn",
    "#7de79d",
    "Bell keeper\u2019s clasp",
    24,
    "potion",
    "1 healing tonic",
    "Orra tied a brass bell to a young stag after the thaw. Its echo now opens a gate beneath the hills.",
    "Watch for the ground circle, retreat and come back for the Verdant Keystone."
  ),
  golem: shore(
    "Vaultheart of the Deep",
    "Gilded Deep",
    4,
    95,
    52,
    "Cobalt keystone",
    "crown",
    "#6ccaff",
    "Deep vein brooch",
    21,
    "ore",
    "1 gold ore",
    "The miners wound a cobalt spring to keep the floodgates shut. Vaultheart stands at the wheel, listening for a knock from below.",
    "Break the cast with Stillstorm or step outside the warning ring."
  ),
  drake: shore(
    "Cinderwing of the Crucible",
    "Ember Crucible",
    7,
    140,
    76,
    "Crimson sail",
    "wing",
    "#ff9384",
    "Crucible pin",
    9,
    "pearl",
    "1 moon pearl",
    "The drake nests in a crock of charcoal. Where its tail touches the kiln, the potters find a line of red glass.",
    "Use the edge of your range. Move as soon as the circle lights up."
  ),
  seraph: shore(
    "Veyra, the Last Star",
    "Skyglass Vault",
    12,
    260,
    120,
    "Astral crown",
    "star",
    "#cbadff",
    "Last light",
    8,
    "shard",
    "1 crown shard",
    "Veyra lent the harbor its first guiding star. The last fragment waits in a lantern at the far end of the vault.",
    "Save your interrupt for a cast you cannot escape. Take the Astral Keystone home."
  )
};
var guarantee = (chance) => Math.ceil(150 / chance);

// src/guardian-book.js
var profile = (name, port, level, xp, trophy, shape, color, rare2, chance, bonus2, power, lore, tactic) => ({ name, port, level, xp, trophy, shape, color, rare: rare2, chance, bonus: bonus2, power, lore, tactic });
var guardianBook = {
  briar: profile(
    "Briar Matriarch",
    "orchid",
    1,
    85,
    "First Blossom",
    "crown",
    "#f08eb9",
    "Beekeeper\u2019s ribbon",
    22,
    { honey: 3 },
    "3 honey",
    "A beekeeper nailed a lifeboat to the oldest pear tree. The roots sailed it home in spring, with a new queen asleep under the oars.",
    "Step back from the petal fan. Move close after the blossoms burst."
  ),
  colossus: profile(
    "Vaultheart",
    "ember",
    3,
    115,
    "Iron Marshal\u2019s helm",
    "crown",
    "#ffb66e",
    "Foundry stamp",
    20,
    { ore: 5 },
    "5 gold ore",
    "The last crew locked the furnace with their tools inside. At dawn the tools walked out in a suit of brass, still punching a shift card.",
    "Ignite the kegs beside the Marshal. Leave the blast radius before they go off."
  ),
  fallslord: profile(
    "Nalu",
    "falls",
    4,
    130,
    "Rainwing\u2019s crest",
    "wing",
    "#71eac1",
    "Raincatcher",
    19,
    { pearl: 1 },
    "1 moon pearl",
    "Nalu learned to carry rain beneath her wings when the bamboo withered. The valley still floods each time she lands.",
    "Sidestep the dive, then cross the first wave to avoid the rest."
  ),
  yule: profile(
    "Briarhart",
    "frost",
    5,
    125,
    "Solstice antlers",
    "horn",
    "#d4f8ff",
    "Silver sleigh bell",
    18,
    { snowdropSeed: 2 },
    "2 snowdrop seeds",
    "The king wandered out in the longest night to bring lost rangers home. His antlers still hold the lamps they left behind.",
    "Run across the hail line. Save your roll for the late frost ring."
  ),
  admiral: profile(
    "The Brass Admiral",
    "gale",
    6,
    145,
    "Last watch anchor",
    "anchor",
    "#eac375",
    "Powder warrant",
    17,
    { bomb: 4 },
    "4 fire flasks",
    "The Admiral traded tomorrow for one more tide to evacuate the city. His watch has been counting down the same fifteen minutes ever since.",
    "Cross the broadside lanes and strike during the reload."
  ),
  rimelord: profile(
    "Skadi",
    "rime",
    7,
    155,
    "Aurora tusk",
    "fang",
    "#87cdff",
    "Blue iceheart",
    16,
    { potion: 3 },
    "3 healing tonics",
    "Skadi carved the first ice road with a single tusk. Every winter a second trail appears alongside it, made of unbroken glass.",
    "Dodge sideways through the ice lanes. Circle behind the tusk sweep."
  ),
  wyvern: profile(
    "Cinderwing",
    "caldera",
    8,
    135,
    "Prismatic pinion",
    "wing",
    "#ff996a",
    "Ember plume",
    15,
    { orchidSeed: 2 },
    "2 orchid seeds",
    "Flint remembers a blue egg in the furnace and a glass roof that melted like snow. Every shard still reflects a different sky.",
    "Stay clear of the dive mark. Fight the wing before drawing the Titan."
  ),
  breaker: profile(
    "Riftbreaker",
    "caldera",
    9,
    165,
    "Faultline spire",
    "horn",
    "#d6a0ff",
    "Seismic core",
    14,
    { starfruitSeed: 2 },
    "2 starfruit seeds",
    "Miners struck a seam that sang the warning chord back to them. It took three bells for anyone to realize the mountain was waking.",
    "Cut through a gap between fissures. A breaker during windup can interrupt a slam."
  ),
  oracle: profile(
    "The Sunken Oracle",
    "lagoon",
    10,
    175,
    "Choir shell",
    "anchor",
    "#7ee3ec",
    "Pearlsong",
    13,
    { essence: 6 },
    "6 wild essence",
    "The Oracle keeps a ledger of ships that never returned. On still nights the drowned choir sings the names in reverse, calling sailors back to port.",
    "Leave the vortex and hold guard against the pulse that follows."
  ),
  cinderlord: profile(
    "Varka",
    "cinder",
    11,
    185,
    "Magma claw",
    "fang",
    "#ff8f79",
    "Kiln banner",
    12,
    { shard: 1 },
    "1 crown shard",
    "Varka buries each piece of molten glass in the black sand. Beneath the beach lies a mosaic of the coast before the volcano rose.",
    "Slip behind the pincers. Watch for a delayed eruption on the second crack."
  ),
  solarlord: profile(
    "Aurex",
    "solar",
    13,
    205,
    "Regent\u2019s sun",
    "crown",
    "#ffdb77",
    "Regent\u2019s seal",
    11,
    { crystal: 35 },
    "35 crystals",
    "The last regent paid Aurex a coin a day to watch over the court. After the palace sank, the cobra began minting its own.",
    "Stand between the spokes of the sun wheel. Close in after the first coil flashes."
  ),
  orbitlord: profile(
    "Vesper",
    "orbit",
    15,
    225,
    "Midnight armillary",
    "star",
    "#c6a7ff",
    "Celestial bearing",
    10,
    { raidDust: 5 },
    "5 raid dust",
    "The astronomers built Vesper to steer a falling star away from the port. It obeyed. Each winter it must steer the star away again.",
    "Follow the rotating lanes, then roll diagonally through the eclipse."
  ),
  ...shoreBook
};
var crestChance = (kind, tier = 1) => guardianBook[kind].chance + 2 * (tier - 1);
var bountyXP = (kind, tier = 1) => Math.round(guardianBook[kind].xp * (1 + 0.18 * (tier - 1)));
var bonusCrystals = (kind, tier = 1) => Math.round(guardianBook[kind].xp * 0.05 * (tier - 1));
function bounty(p, kind, tier, roll = Math.random) {
  const spec = guardianBook[kind], key2 = "crest_" + kind;
  const xp = bountyXP(kind, tier) + (p.inv.deepEye ? 5 : 0);
  const crystals = bonusCrystals(kind, tier);
  const ordinal = p.bosses[kind];
  const spoils = { xp, crystals };
  p.xp += xp;
  if (ordinal === 1) spoils.trophy = spec.trophy;
  if (p.inv[key2]) spoils.extra = true;
  else if (ordinal >= guarantee(spec.chance) || roll() * 100 < crestChance(kind, tier)) {
    p.inv[key2] = 1;
    spoils.crest = spec.rare;
  }
  return spoils;
}
function claimBonus(p, c) {
  const note = [];
  if (c.spoils?.crystals) {
    p.inv.crystal += c.spoils.crystals;
    note.push("Tier bonus +" + c.spoils.crystals + " crystals");
  }
  if (c.spoils?.extra) {
    const spec = guardianBook[c.kind];
    for (const [k, v] of Object.entries(spec.bonus)) p.inv[k] = (p.inv[k] || 0) + v;
    note.push(spec.rare + " +" + spec.power);
  }
  return note.length ? " \xB7 " + note.join(" \xB7 ") : "";
}
var xpByKind = { wolf: 16, wisp: 19, brawler: 20, archer: 21, sapper: 20, ray: 24 };
function patrolXP(kind, tier = 1, elite = false) {
  return Math.round((xpByKind[kind] || 22) * (1 + 0.15 * (tier - 1)) * (elite ? 1.75 : 1));
}

// src/town.js
var own2 = (obj, id) => typeof id === "string" && Object.hasOwn(obj, id);
var keys = Object.keys;
var entries = Object.entries;
var { min, max, ceil, floor, cos, PI } = Math;
var seasons = ["Spring", "Summer", "Autumn", "Winter"];
var rare = {
  sunflower: "colossus",
  orchid: "wyvern",
  starfruit: "breaker",
  snowdrop: "yule"
};
var champions = {
  ...Object.fromEntries(Object.values(guardianRelics).map((d) => [d.boss, d.name])),
  colossus: "Vaultheart",
  wyvern: "Cinderwing",
  breaker: "Riftbreaker",
  yule: "Briarhart"
};
var wards = {
  ...Object.fromEntries(Object.values(outports).map((d) => [d.boss, d.drops])),
  briar: { crystal: 24, shard: 1, honey: 2, scale: 3, potion: 1 },
  admiral: { crystal: 36, shard: 2, bomb: 3, ore: 3 },
  oracle: { crystal: 44, shard: 3, pearl: 2, essence: 4 },
  colossus: { crystal: 32, shard: 2, sunflowerSeed: 2, ironSeal: 1 },
  wyvern: { crystal: 38, shard: 2, orchidSeed: 2, feather: 1 },
  breaker: { crystal: 42, shard: 2, starfruitSeed: 2, crownstone: 1 },
  yule: { crystal: 30, shard: 2, snowdropSeed: 2, gift: 2 }
};
var drops = {
  ray: { crystal: 7, fish: 2, essence: 1 },
  brawler: { ore: 1, crystal: 5 },
  archer: { essence: 1, crystal: 6 },
  sapper: { bomb: 1, crystal: 5 },
  wolf: { scale: 1, crystal: 5 },
  wisp: { essence: 2, crystal: 5 },
  ...wards
};
var forage = {
  wild: { bramble: 2, essence: 1 },
  fir: { fir: 2 },
  ore: { ore: 2, crystal: 3 },
  orchard: { apple: 2, honey: 1 }
};
var items = {};
for (const [id, name, sell] of [
  ...Object.values(guardianRelics).map((e) => [e.relic, e.title, 0]),
  ...entries(guardianBook).map(([kind, s]) => ["crest_" + kind, s.rare + " \xB7 crest", 0]),
  ["raidDust", "Raid dust", 0],
  ...entries(supplies).map(([key2, s]) => [key2, s.name, 0]),
  ...entries(designs).map(([key2, s]) => ["stored_" + key2, s.name + " \xB7 stored", 0]),
  ["deckMortar", "Brass deck mortar", 0],
  ["broadside", "Thunder broadside", 0],
  ["tideCog", "Tide cog", 0],
  ["starLens", "Starfall lens", 0],
  ["crystal", "Lumen crystal", 0],
  ["fish", "River fish", 3],
  ["ore", "Gold ore", 5],
  ["essence", "Wild essence", 4],
  ["scale", "Briar scale", 8],
  ["pearl", "Moon pearl", 22],
  ["shard", "Crown shard", 24],
  ["potion", "Healing tonic", 0],
  ["bomb", "Fire flask", 0],
  ["ironSeal", "Marshal\u2019s seal", 0],
  ["feather", "Prism feather", 0],
  ["crownstone", "Riftstone", 0],
  ["gift", "Snowbell parcel", 0],
  ["fir", "Silver fir tip", 11],
  ["apple", "Blush apple", 7],
  ["honey", "Wild honey", 10],
  ["bramble", "Bramble berries", 4]
]) items[id] = { id, name, sell };
for (const [id, c] of entries(crops_default)) {
  c.seed = id + "Seed";
  c.duration = 12 * c.days;
  items[id] = { id, name: c.name, sell: c.sell };
  items[c.seed] = { id: c.seed, name: c.name + " seed", sell: 0 };
}
var decor2 = ["lantern", "chimes", "sprig", "garland"];
var meal = "Eat immediately for +25% damage";
var recipes = [
  { id: "potion", name: "Healing tonic", cost: { turnip: 1, bramble: 1 }, detail: "Restore " + itemRules.potion.strength + " HP on use." },
  { id: "bomb", name: "Fire flask", cost: { fir: 1, ore: 1, turnip: 1 }, detail: "Throw to ignite nearby powder stores." },
  { id: "soup", name: "Lighthouse chowder", cost: { fish: 1, turnip: 1 }, buff: 60, detail: meal + " for 60s." },
  { id: "jam", name: "Blush preserve", cost: { apple: 1, bramble: 1 }, buff: 35, detail: meal + " for 35s." },
  { id: "skewer", name: "Dockside skewer", cost: { fish: 1, tomato: 1 }, buff: 90, detail: meal + " for 90s." },
  { id: "tea", name: "Winter tea", cost: { berry: 1, honey: 1 }, buff: 120, detail: meal + " for 120s." },
  { id: "copper", name: "Copper binding", cost: { carrot: 1, ore: 2, crystal: 10 }, gear: 1 },
  { id: "lunar", name: "Moonseal binding", cost: { ore: 3, pearl: 1, carrot: 1, crystal: 2 * itemRules.sword.basePrice }, gear: 2 },
  { id: "crown", name: "Crownfire binding", cost: { ore: 5, essence: 3, shard: 2, crystal: 5 * itemRules.sword.basePrice }, gear: 3 },
  { id: "lantern", name: "Moth lantern", cost: { fir: 1, bramble: 1, crystal: 3 } },
  { id: "chimes", name: "Porch chimes", cost: { ore: 2, pearl: 1, crystal: 5 } },
  { id: "sprig", name: "Winter wreath", cost: { snowdrop: 1, fir: 1, gift: 1 } },
  { id: "garland", name: "Moonlight garland", cost: { sunflower: 1, orchid: 1, shard: 1 } },
  { id: "winter", name: "Winter regalia", cost: { gift: 1, shard: 1 }, detail: "Unlock a festive outfit." },
  { id: "canal", name: "Fund irrigation", cost: { ironSeal: 1, ore: 2, shard: 1, crystal: 12 }, town: 1, detail: "One extra crop per harvest." },
  { id: "orchard", name: "Rebuild the orchard", cost: { crownstone: 1, apple: 2, shard: 2, crystal: 20 }, town: 2, detail: "Gather an extra item at each site." },
  { id: "pier", name: "Extend the pier", cost: { feather: 1, fish: 3, fir: 2, shard: 2, crystal: 30 }, town: 3, detail: "Double your catch." }
];
for (const r of recipes) {
  items[r.id] ??= { id: r.id, name: r.name, sell: 0 };
  r.detail ??= r.gear ? "Permanent +" + r.gear * itemRules.sword.bonus + " total weapon damage." : "Furnish Honeybell Cottage.";
}
var additions = [
  { id: "sunResin", name: "Sun resin", cost: { fir: 1, essence: 1 }, detail: "Seal a medicine roll or bind a bundle of fire flasks." },
  { id: "tideCord", name: "Tide cord", cost: { timber: 2, bramble: 1 }, detail: "Lash a dock together or wrap provisions for Willowstead." },
  { id: "mistGlass", name: "Mist glass", cost: { ore: 1, essence: 2 }, detail: "A hollow lens for making prism glass or a starfire brazier." },
  { id: "fieldRoll", name: "Herbalist\u2019s roll", cost: { sunResin: 1, turnip: 2, honey: 1 }, result: "potion", yield: 3, detail: "Pack three individual healing tonics." },
  { id: "fireRack", name: "Ember rack", cost: { sunResin: 1, ore: 2, pepper: 1 }, result: "bomb", yield: 3, detail: "Fill three fire flasks for your next expedition." },
  { id: "rations", name: "Orchard parcel", cost: { tideCord: 1, apple: 1, fish: 1 }, result: "meals", yield: 2, detail: "Take two trail meals to the Willowstead board." },
  { id: "glasswork", name: "Prism casting", cost: { mistGlass: 1, crystal: 4 }, result: "prismglass", yield: 2, detail: "Cast two panes for the lodge at Willowstead." },
  { id: "landing", name: "Ropewalk landing", cost: { tideCord: 1, fir: 2, fish: 1 }, result: "stored_dock", detail: "Place your fishing dock at the harbor workshop." },
  { id: "starfire", name: "Bottled starlight", cost: { mistGlass: 1, ore: 1, bramble: 1 }, result: "stored_brazier", detail: "Place a starfire brazier on a harbor workshop pad." }
];
for (const r of additions) if (!r.result) items[r.id] = { id: r.id, name: r.name, sell: 0 };
var workshop = [...recipes, ...additions];
var repeatable = (r) => !(r.gear || r.town || r.buff || decor2.includes(r.id) || r.id === "winter");
var craftSerial = (p) => p.forgeSerial ?? 0;
function orderFor(p, r, amount2 = 1) {
  const result = r.result || r.id, units = (r.yield || 1) * amount2;
  const cost2 = Object.fromEntries(entries(r.cost).map(([k, n]) => [k, n * amount2]));
  const owned = r.gear ? r.gear <= p.gear : r.town ? r.town <= p.town : !r.buff && !repeatable(r) && p.inv[result] > 0;
  const lock2 = owned ? "Complete" : r.gear > p.gear + 1 ? "Fit the previous binding first" : r.town > p.town + 1 ? "Complete the previous project first" : r.buff && p.buff >= 240 ? "Meal bonus is full" : repeatable(r) && (p.inv[result] || 0) > 1e9 - units ? "Pack full" : "";
  return { result, units, cost: cost2, owned, lock: lock2, ready: !lock2 && enough(p, cost2), token: "make:" + r.id + ":" + amount2 + ":" + craftSerial(p) };
}
function make(p, r, n) {
  const { cost: cost2, lock: lock2, ready, result, units } = orderFor(p, r, n);
  if (!ready) return lock2 || "Gather " + label(cost2) + ".";
  change(p, cost2, -1);
  if (r.gear) p.gear = r.gear;
  else if (r.town) p.town = r.town;
  else if (r.buff) p.buff = min(240, p.buff + r.buff);
  else {
    change(p, { [result]: units });
    if (r.id === "winter") p.outfit = "winter";
  }
  p.skills[r.buff ? "cooking" : "crafting"] += n;
  p.xp += 4 * n;
  progress(p, "craft", r.id, n);
  p.forgeSerial = craftSerial(p) + 1;
  return r.buff ? r.name + " \xB7 +25% damage for " + ceil(p.buff) + "s" : repeatable(r) ? "+" + units + " \xD7 " + itemName(result) + " \xB7 +" + 4 * n + " XP" : r.name + " complete";
}
var itemName = (id) => own2(items, id) ? items[id].name : String(id ?? "");
var label = (cost2) => entries(cost2).map(([id, n]) => n + " \xD7 " + itemName(id)).join(" \xB7 ");
var enough = (p, cost2) => entries(cost2).every(([id, n]) => (p.inv[id] || 0) >= n);
function change(p, bag, sign = 1) {
  for (const [id, n] of entries(bag)) p.inv[id] = min(max(1e9, p.inv[id] || 0), (p.inv[id] || 0) + n * sign);
}
var emptyPlot = () => ({ crop: "", age: 0, duration: 0, days: 0, water: false, ready: false, color: "#6d422c" });
var fresh = { turnipSeed: 5, carrotSeed: 3, tomatoSeed: 1, radishSeed: 2, lettuceSeed: 2, cornSeed: 1 };
var villagersById = keys(villagers_default);
var emptyBonds = () => Object.fromEntries(villagersById.map((id) => [id, 0]));
function initTown(p) {
  p.inv ??= { crystal: 20, potion: 3, bomb: 2 };
  p.xp ??= 0;
  p.bosses ??= {};
  for (const kind of keys(wards)) {
    const n = p.counts?.["kill:" + kind];
    if (Number.isSafeInteger(n) && n > (p.bosses[kind] || 0)) p.bosses[kind] = n;
  }
  p.gear ??= 0;
  if (!p.plots) {
    p.plots = plots.map(emptyPlot);
    for (const [key2, n] of entries(fresh)) p.inv[key2] ??= n;
  }
  p.bonds ??= emptyBonds();
  p.seed ??= "turnip";
  p.town ??= 0;
  p.buff ??= 0;
  p.decor ??= "";
  p.outfit ??= "";
  p.lines ??= {};
  p.answers ??= {};
  p.claims ??= {};
  p.counts ??= {};
  for (const r of recipes) {
    if (r.gear && r.gear <= p.gear || r.town && r.town <= p.town || decor2.includes(r.id) && p.inv[r.id])
      p.counts["craft:" + r.id] ??= 1;
  }
  p.nodeTimers ??= {};
  p.fishing ??= null;
  p.skills ??= { gardening: 0, foraging: 0, fishing: 0, cooking: 0, crafting: 0 };
  initHomestead(p);
  return p;
}
function progress(p, type, item, count4 = 1, deferTreasure = false) {
  if (!Number.isSafeInteger(count4) || count4 < 1) return "";
  const event3 = type + ":" + item;
  p.counts[event3] = min(1e9, (p.counts[event3] || 0) + count4);
  const total2 = type + ":*";
  if (event3 !== total2) p.counts[total2] = min(1e9, (p.counts[total2] || 0) + count4);
  if (type !== "kill" || !own2(drops, item)) return "";
  p.catalog["enemy:" + item] = true;
  if (item === "ray") p.catalog["creature:ray"] = true;
  if (p.inv.roseheart && p.hp > 0) p.hp = min(p.maxHp, p.hp + 4);
  if (p.inv.ivoryChime && p.counts["kill:*"] % 8 === 0) change(p, { potion: 1 });
  if (p.inv.fuse && p.counts["kill:*"] % 4 === 0) change(p, { bomb: 1 });
  if (own2(wards, item)) {
    p.bosses[item] = (p.bosses[item] || 0) + 1;
    p.lastBoss = item;
    if (deferTreasure) return "";
  }
  return grantTreasure(p, item, p.bosses[item]);
}
function grantTreasure(p, item, ordinal) {
  if (!own2(drops, item)) return "";
  const loot = drops[item];
  change(p, loot);
  const found = own2(wards, item) ? relicDrop(p, item, Math.random, ordinal) : "";
  return (found ? found + " \xB7 " : "") + "+" + label(loot);
}
function rain(ctx) {
  return /rain|snow|storm|sleet/i.test(ctx.weather || "");
}
function season(ctx) {
  return floor((ctx.time || 0) / 420) % 4;
}
function water(p, bed2) {
  bed2.water = true;
  progress(p, "water", bed2.crop);
}
function tickTown(p, dt, ctx) {
  if (p.buff > 0) p.buff = max(0, p.buff - dt);
  for (const id of keys(p.nodeTimers)) {
    if ((p.nodeTimers[id] -= dt) <= 0) delete p.nodeTimers[id];
  }
  if (p.fishing && (ctx.time > p.fishing.end || p.fishing.end > ctx.time + 10 || p.zone !== "harbor" && p.zone !== "sea" || p.room || p.travel)) p.fishing = null;
  p.sonar = max(0, p.sonar - dt);
  p.charmTime = max(0, p.charmTime - dt);
  growGarden(p, dt, rain(ctx), water);
}
var walks = {
  mira: [1.5, 0],
  pipkin: [0, 2],
  clove: [-1.6, 0.5],
  flint: [1, 0.3],
  lark: [2, 0.5],
  finch: [1, 1.4],
  rosie: [2, 0],
  pearl: [0, 2],
  ivo: [1.7, 0]
};
function npcList(ctx = {}) {
  const t = ctx.time || 0, hour = ctx.hour ?? 10;
  return villagersById.map((id, i) => {
    const { x, z } = npcHomes[id], [dx, dz] = walks[id], v = villagers_default[id];
    const watches = id === "pearl" || id === "ivo";
    const onDuty = watches ? hour < 8 || hour >= 16 : hour >= 6 && hour < 21;
    const since = watches ? (hour + 8) % 24 : (hour + 18) % 24;
    const end = watches ? 16 : 15;
    const duty = max(0, min(1, since * 4, (end - since) * 4));
    const leg = 6.2 + i % 4 * 0.55;
    const phase3 = (t + i * 3.7) % (2 * leg);
    const dir = phase3 < leg ? 1 : -1;
    const fraction = min(1, phase3 % leg / 3.75);
    const offset = -0.87 * dir * duty * cos(fraction * PI);
    const moving = duty > 0.06 && fraction > 0.04 && fraction < 0.96;
    return {
      id,
      name: v.name,
      role: v.role,
      hat: v.hat,
      color: v.color,
      faction: v.faction,
      x: x + dx * offset,
      z: z + dz * offset,
      yaw: moving ? Math.atan2(dx * dir, dz * dir) : 0,
      moving,
      shift: onDuty ? watches ? "Night watch" : "Working" : "Off duty"
    };
  });
}
var factionOf = (id) => accord_default.factions.find((f) => f.id === id);
var goalMet = (p, q) => q.steps.every((step2) => (p.counts[step2.event] || 0) >= step2.goal);
var conversationKey = (p, ctx) => [p.mode, p.lastBoss, ctx.weather, ctx.hour < 6 || ctx.hour >= 19].join("/");
function dialogue2(p, id, ctx = {}, topic) {
  if (!topic) topic = p.voice?.id === id && p.voice.context === conversationKey(p, ctx) && p.voice.until > ctx.time && p.voice.until <= ctx.time + 45 ? p.lines[id] : "greet";
  if (!own2(villagers_default, id)) return "";
  const v = villagers_default[id], hour = ctx.hour ?? 10;
  if (topic === "glass") return testimonyLine(p, id);
  if (topic === "decision") return v.decision.question;
  if (topic === "answer" && own2(p.answers, id)) return v.decision.answers[p.answers[id]].reply;
  if (topic === "story") return v.tales[min(3, p.bonds[id] || 0)];
  if (topic === "advice") return v.tip;
  if (topic === "guild") return factionOf(v.faction).detail;
  if (topic === "accord") return accord_default.history[(p.counts["story:" + id] || 0) % accord_default.history.length];
  if (topic === "boss" && p.lastBoss) return accord_default.bosses[p.lastBoss];
  if (topic === "gift") return itemName(v.gift) + " for me? I\u2019ll remember this.";
  if (topic.startsWith("quest:")) {
    const q = quests_default.find((q2) => q2.id === topic.slice(6) && q2.npc === id);
    if (q) return p.claims[q.id] ? q.finish : q.story;
  }
  const context2 = p.mode === "fight" ? v.fight : rain(ctx) ? v.weather : hour < 6 || hour >= 19 ? v.night : v.greeting;
  return context2 + (p.lastBoss ? " " + accord_default.bosses[p.lastBoss] : "");
}
function choices(p, { action, id }, ctx = {}) {
  const rows = [];
  const offer2 = (item, label2, detail, disabled, run) => rows.push({ action, id, item, label: label2, detail, disabled: !!disabled, run });
  const gain = (skill, xp = 2) => {
    p.skills[skill] += 1;
    p.xp += xp;
  };
  const t = ctx.time || 0;
  if (action === "talk" && own2(villagers_default, id)) {
    const v = villagers_default[id], bond = p.bonds[id] || 0;
    const open = quests_default.filter((q) => q.npc === id && !p.claims[q.id]);
    const reply = (topic) => {
      p.lines[id] = topic;
      p.voice = { id, context: conversationKey(p, ctx), until: t + 45 };
      return dialogue2(p, id, ctx, topic);
    };
    const file = caseFile(p, id);
    offer2("glass", file?.ready ? "File evidence \xB7 +24 crystals and 30 XP" : file?.title || "What happened on Glass Lane?", file?.next || "Hear a witness", false, () => {
      recordTestimony(p, id);
      return reply("glass");
    });
    for (const q of open.filter((q2) => goalMet(p, q2))) {
      offer2("quest:" + q.id, "Complete \xB7 " + q.title, label(q.reward), false, () => {
        p.claims[q.id] = true;
        p.bonds[id] = min(5, bond + 1);
        p.xp += 15;
        change(p, q.reward);
        progress(p, "quest", q.id);
        reply("quest:" + q.id);
        return q.title + " \xB7 +" + label(q.reward);
      });
    }
    if (p.lines[id] === "decision" && !own2(p.answers, id)) {
      for (const [index2, answer] of v.decision.answers.entries()) {
        offer2("answer:" + index2, answer.text, "Receive " + itemName(answer.gift), false, () => {
          p.answers[id] = index2;
          p.bonds[id] = min(5, bond + 1);
          change(p, { [answer.gift]: 1 });
          return reply("answer");
        });
      }
    } else if (own2(p.answers, id)) {
      const answer = v.decision.answers[p.answers[id]];
      offer2("remember", "Remember our plan?", answer.text, false, () => reply("answer"));
    } else offer2("decision", "What\u2019s on your mind?", v.decision.question, false, () => reply("decision"));
    offer2("greet", "How are you?", v.role + " \xB7 " + bond + "/5 hearts", false, () => {
      if (!p.counts["talk:" + id]) p.bonds[id] = min(5, bond + 1);
      progress(p, "talk", id);
      return reply("greet");
    });
    offer2("advice", "Any advice?", v.role + " tips", false, () => reply("advice"));
    offer2("story", "Tell me about yourself", "Friendship opens new stories", false, () => reply("story"));
    offer2("gift", "Give " + itemName(v.gift), "You have " + (p.inv[v.gift] || 0), !p.inv[v.gift], () => {
      p.bonds[id] = min(5, bond + 1);
      p.inv[v.gift]--;
      progress(p, "gift", id);
      return reply("gift");
    });
    for (const q of open.filter((q2) => !goalMet(p, q2))) {
      const step2 = q.steps.find((s) => (p.counts[s.event] || 0) < s.goal);
      offer2("quest:" + q.id, q.title, step2.label, false, () => reply("quest:" + q.id));
    }
    offer2("guild", "Who do you work with?", factionOf(v.faction).name, false, () => reply("guild"));
    offer2("accord", "Tell me about the Accord", "Hear the next chapter", false, () => {
      if (p.lines[id] === "accord") progress(p, "story", id);
      return reply("accord");
    });
    if (p.lastBoss) offer2("boss", "Any news from the ferry?", champions[p.lastBoss], false, () => reply("boss"));
  }
  if (action === "plot" || action === "seed") {
    const bed2 = Number.isInteger(id) && id >= 0 && id < p.plots.length ? p.plots[id] : null;
    if (action === "plot" && !bed2) return rows;
    if (action === "seed" || !bed2.crop) {
      const sorted = keys(crops_default).sort((a, b) => Number(b === p.seed) - Number(a === p.seed));
      for (const crop of sorted) {
        const c = crops_default[crop], n = p.inv[c.seed] || 0;
        if (!n) continue;
        offer2(crop, (action === "seed" ? "Select " : "Plant ") + c.name, n + " seeds \xB7 " + plotSeconds(p, { ...c, crop, age: 0 }) + "s \xB7 " + seasons[c.season] + " bonus", false, () => {
          p.seed = crop;
          if (action === "seed") return c.name + " selected";
          p.inv[c.seed]--;
          Object.assign(bed2, emptyPlot(), { crop, duration: c.duration, days: c.days, color: c.color });
          progress(p, "plant", crop);
          return c.name + " planted \xB7 Water for faster growth";
        });
      }
      if (!rows.length) offer2("empty", "Out of seeds", "Get a free turnip seed at market", true);
    } else {
      const crop = bed2.crop, c = crops_default[crop];
      if (bed2.ready) {
        const n = 1 + Number(p.town >= 1) + Number(season(ctx) === c.season) + Number(p.skills.gardening >= 30) + Number(masteryTier(p, crop) >= 2);
        offer2("harvest", "Harvest " + c.name, "Pick " + n, false, () => {
          change(p, { [crop]: n });
          gain("gardening", 3);
          progress(p, "harvest", crop, n);
          p.mastery[crop] = max(p.mastery[crop] || 0, p.counts["harvest:" + crop]);
          Object.assign(bed2, emptyPlot());
          return "+" + n + " " + c.name;
        });
      } else {
        const seconds = plotSeconds(p, bed2);
        offer2("water", (bed2.water ? plotStage(bed2) + " \xB7 " : "Water ") + c.name, seconds + "s to harvest" + (bed2.water ? "" : " \xB7 Speed up growth"), bed2.water, () => {
          water(p, bed2);
          return c.name + " watered";
        });
      }
    }
  }
  if (action === "gather" && id === "well") {
    const dry2 = p.plots.filter((b) => b.crop && !b.ready && !b.water);
    offer2("gather", "Water all beds", dry2.length ? dry2.length + " growing beds" : "No dry crops", !dry2.length, () => {
      for (const b of dry2) water(p, b);
      progress(p, "gather", id);
      return "Watered " + dry2.length + " beds";
    });
  }
  if (action === "gather" && own2(forage, id)) {
    const loot = { ...forage[id] }, wait = ceil(p.nodeTimers[id] || 0);
    if (p.town >= 2) loot[keys(loot)[0]]++;
    if (masteryTier(p, id) >= 2) loot[keys(loot)[0]]++;
    offer2("gather", "Gather " + itemName(keys(loot)[0]), wait ? "Replenishes in " + wait + "s" : label(loot), wait, () => {
      change(p, loot);
      p.nodeTimers[id] = masteryTier(p, id) >= 1 ? 9 : 12;
      gain("foraging");
      progress(p, "gather", id);
      p.mastery[id] = p.counts["gather:" + id];
      return "+" + label(loot);
    });
  }
  if (action === "fish" && id === "pond") {
    if (!p.fishing || p.fishing.end < t) {
      offer2("cast", "Cast line", "Wait for the float to dip, then reel.", false, () => {
        const bite = t + 1.5 + p.skills.fishing * 7 % 13 / 8;
        p.fishing = { start: t, bite, end: bite + 4 };
        return "Line cast \xB7 Reel in " + ceil(bite - t) + "s";
      });
    } else {
      const wait = ceil(p.fishing.bite - t), left = ceil(p.fishing.end - t);
      offer2("reel", wait > 0 ? "Wait for a bite" : "Reel now", wait > 0 ? wait + "s to bite" : left + "s left", wait > 0, () => {
        const loot = { fish: p.town >= 3 ? 2 : 1 }, line2 = p.fishing;
        gain("fishing", 4);
        if (p.skills.fishing % 4 === 0) loot.pearl = 1;
        change(p, loot);
        p.fishing = null;
        progress(p, "fish", "fish", loot.fish);
        return (p.zone === "harbor" ? landFish(p, line2, ctx, 9).notice + " \xB7 " : "") + "+" + label(loot);
      });
    }
  }
  if (action === "craft") {
    for (const r of workshop) {
      const { cost: cost2, owned, lock: lock2, ready } = orderFor(p, r);
      if (!owned) offer2(r.id, r.name, (lock2 || r.detail) + " \xB7 " + label(cost2), !ready, () => make(p, r, 1));
    }
  }
  if (action === "market") {
    for (const [key2, n] of entries(p.inv)) {
      if (n <= 0 || !items[key2]?.sell) continue;
      const value = items[key2].sell;
      offer2("sell:" + key2, "Sell " + itemName(key2), "+" + value + " crystals \xB7 " + n + " held", false, () => {
        p.inv[key2]--;
        change(p, { crystal: value });
        progress(p, "sell", key2);
        return "+" + value + " Lumen crystals";
      });
    }
    for (const [key2, c] of entries(crops_default)) {
      const boss2 = rare[key2], locked = boss2 && !p.bosses[boss2];
      const price = key2 === "turnip" && !p.inv.turnipSeed ? 0 : ceil(c.buy * (p.bonds.pipkin >= 4 ? 0.9 : 1));
      offer2("seed:" + key2, c.name + " seed", locked ? "Defeat " + champions[boss2] : (price ? price + " crystals" : "Free refill") + " \xB7 " + plotSeconds(p, { ...c, crop: key2, age: 0 }) + "s \xB7 " + (p.inv[c.seed] || 0) + " held", locked || p.inv.crystal < price, () => {
        change(p, { crystal: -price, [c.seed]: 1 });
        progress(p, "buy", key2);
        p.seed = key2;
        return "+" + c.name + " seed";
      });
    }
    for (const [key2, price] of [["potion", 12], ["bomb", itemRules.bomb.basePrice], ["fish", 8], ["ore", 12], ["pearl", 65], ["essence", 14]]) {
      offer2("buy:" + key2, "Buy " + itemName(key2), price + " crystals", p.inv.crystal < price, () => {
        change(p, { crystal: -price, [key2]: 1 });
        progress(p, "buy", key2);
        return "+" + itemName(key2);
      });
    }
  }
  if (action === "decorate") {
    for (const key2 of decor2) {
      const owned = !!p.inv[key2], here = p.decor === key2;
      offer2(key2, itemName(key2), here ? "On display" : owned ? "Display at home" : "Craft to unlock", !owned || here, () => {
        p.decor = key2;
        progress(p, "decorate", key2);
        return itemName(key2) + " on display";
      });
    }
    if (p.decor) offer2("remove", "Store decoration", "Return to the cottage chest", false, () => {
      p.decor = "";
      return "Decoration stored";
    });
    if (p.inv.winter) offer2("outfit", p.outfit ? "Remove winter regalia" : "Wear winter regalia", "Frostpine keepsake", false, () => {
      p.outfit = p.outfit ? "" : "winter";
      return p.outfit ? "Winter regalia equipped" : "Regalia stored";
    });
  }
  return rows;
}
function townAct(p, msg, ctx) {
  if (msg.action === "craft" && typeof msg.item === "string" && msg.item.startsWith("make:")) {
    const [, id, amount2] = msg.item.split(":"), n = Number(amount2);
    const r = workshop.find((q) => q.id === id);
    if (!r || !Number.isInteger(n) || n < 1 || n > (repeatable(r) ? 5 : 1)) return "Invalid workshop order.";
    if (msg.item !== orderFor(p, r, n).token) return "Order changed. Check your pack.";
    return make(p, r, n);
  }
  const row = choices(p, msg, ctx).find((option) => option.item === msg.item);
  if (!row) return "That action is no longer available.";
  if (row.disabled) return row.detail;
  return row.run();
}

// src/riding.js
var catchList = fish.slice(0, 6).map((f) => f.name);
var mounts = { stag: "Forest stag", wolf: "Timber wolf", elk: "Moon elk" };
var speeds = { stag: 11, wolf: 11, elk: 14 };
var dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
var habitat = Object.fromEntries(hotspots.map((h) => [h.id, fish.findIndex((f) => f.id === h.id)]));
var places = [
  ...ports.map((q) => ({ ...q, action: "land", name: "Dock \xB7 " + q.name })),
  ...hotspots.map((q) => ({ ...q, action: "fish", name: q.name + " \xB7 \xD72" }))
];
function seaPoints() {
  return places;
}
function initRide(p) {
  p.startled = p.spinGrace = p.surge = 0;
  p.boost = tuning.sailing.duration;
  p.boosting = false;
  p.fishBook = catchList.filter((f) => Array.isArray(p.fishBook) && p.fishBook.includes(f));
  p.moonElk = !!p.moonElk || p.fishBook.length === catchList.length;
  if (p.zone === "sea") {
    p.mode = "farm";
    p.mount = "";
    if (!isOpenSea(p.x, p.z)) {
      p.x = 0;
      p.z = 18;
    }
  }
  if (!ports.some((q) => q.id === p.zone) || p.mode !== "farm" || !Object.hasOwn(mounts, p.mount)) p.mount = "";
  if (p.mount === "elk" && !p.moonElk) p.mount = "stag";
  return p;
}
var event = (p, ctx, type) => ctx.emit({ type, zone: p.zone, x: p.x, z: p.z, who: p.id });
function cast(p, msg, ctx, stop2) {
  const active = p.fishing && ctx.time <= p.fishing.end;
  if (!active) {
    if (msg.item === "reel") return "That fish got away. Cast again.";
    const aimed = Object.hasOwn(msg, "x") || Object.hasOwn(msg, "z");
    const target = castTarget(p, aimed ? msg : null);
    if (!target) return "Aim into clear water away from the shore.";
    stop2(p);
    const response2 = townAct(p, { action: "fish", id: "pond", item: "cast" }, ctx);
    if (!p.fishing) return response2;
    const { x, z } = target;
    const spot = shoalAt(target), tide = tideAt(aimed ? target : p);
    Object.assign(p.fishing, { tide, aimed, reach: tackle(p).range, fromX: p.x, fromZ: p.z, x, z, spot: spot?.id || "" });
    event(p, ctx, "fish");
    return tide !== void 0 ? "Rare waters \xB7 Reel on gold for a chance at the " + fish[tide].name : response2 + (spot ? " \xB7 " + spot.name : "");
  }
  const line2 = p.fishing;
  if (Math.hypot(p.x - line2.fromX, p.z - line2.fromZ) > 2) {
    p.fishing = null;
    return "Line slipped. Hold still for the bite.";
  }
  if (ctx.time < line2.bite || msg.item === "cast") return "Hold the line \xB7 " + Math.max(0, Math.ceil(line2.bite - ctx.time)) + "s";
  const rich = shoalAt(line2);
  const kind = rich ? habitat[rich.id] : 0, species = catchList[kind];
  const before = p.inv.fish || 0, pearls = p.inv.pearl || 0;
  const message = townAct(p, { action: "fish", id: "pond", item: "reel" }, ctx);
  if (p.fishing || !(p.inv.fish > before)) return message;
  if (rich || p.sonar > 0) {
    const bonus2 = p.inv.fish - before;
    p.inv.fish += bonus2;
    progress(p, "fish", "fish", bonus2);
    if (rich) p.inv.pearl = (p.inv.pearl || 0) + 1;
  }
  const rare2 = p.skills.fishing % (rich ? 6 : 30) === 0;
  if (rare2) p.inv.shard = (p.inv.shard || 0) + 1;
  const result = landFish(p, line2, ctx, kind);
  const fresh2 = kind < 6 && result.kind === kind && !p.fishBook.includes(species);
  if (fresh2) p.fishBook.push(species);
  const unlock = !p.moonElk && p.fishBook.length === catchList.length;
  if (unlock) p.moonElk = true;
  event(p, ctx, unlock ? "quest" : "fish");
  const change2 = (p.inv.pearl || 0) - pearls;
  const rod = tackle(p);
  const upgrade = rod.range > line2.reach ? " \xB7 " + rod.name + " unlocked \xB7 " + rod.range + " m casts" : "";
  return result.notice + " \xB7 +" + (p.inv.fish - before) + " fish" + (change2 ? " \xB7 +" + change2 + " pearl" : "") + (rare2 ? " \xB7 +1 shard" : "") + (unlock ? " \xB7 Moon elk unlocked!" : fresh2 ? " \xB7 Catch book " + p.fishBook.length + "/6" : "") + upgrade;
}
function rideAct(p, msg, ctx, { stop: stop2, go, toast }) {
  const { action, item } = msg, atSea = p.zone === "sea";
  function tell(text) {
    toast(text);
    return true;
  }
  if (atSea) {
    if (action === "emote" || action === "pet" || action === "auto") return false;
    if (action === "land") {
      if (p.fishing) return tell("Reel in before docking.");
      const destination = ports.find((s) => s.id === (msg.id || item));
      if (!destination || dist(p, destination) > destination.range) return tell("Sail closer to the landing.");
      p.mount = "";
      p.surge = p.startled = p.spinGrace = 0;
      p.boosting = false;
      currents.delete(p);
      go(destination.id, 0, 18.5);
      p.mode = destination.id === "harbor" || destination.id === "settlement" || outports[destination.id] ? "farm" : "fight";
      progress(p, "sail", destination.id);
      event(p, ctx, "travel");
      return tell("Docked at " + destination.name);
    }
    if (action === "fish") return tell(cast(p, msg, ctx, stop2));
    return tell("Dock your skiff to do that.");
  }
  if (action === "land") return true;
  if (action === "boat") {
    const port = ports.find((q) => q.id === p.zone);
    if (!port || dist(p, dock) > 3.5) return tell("Meet your skiff at the ferry dock.");
    p.mount = "";
    p.mode = "farm";
    const dir = port.id === "harbor" ? -1 : 1;
    go("sea", port.x, port.z + dir * 4);
    p.yaw = dir < 0 ? Math.PI : 0;
    event(p, ctx, "horn");
    return tell("Full sail \xB7 Hold Shift or push the stick to its rim to boost.");
  }
  if (action === "mount") {
    if (!ports.some((q) => q.id === p.zone)) return tell("Call your mount outdoors.");
    if (p.mode !== "farm") return tell("Switch to Farm to ride.");
    if (item !== "" && !Object.hasOwn(mounts, item)) return true;
    if (item === "elk" && !p.moonElk) return tell("Discover all six fish to unlock the Moon elk.");
    const pick = item === "stag" && p.moonElk ? "elk" : item;
    stop2(p);
    p.mount = pick === p.mount ? "" : pick;
    event(p, ctx, "ui");
    return tell(p.mount ? mounts[p.mount] + " \xB7 " + speeds[p.mount] + " m/s" : "Dismounted");
  }
  if (p.mount && ["mode", "ferry", "enter", "fish", "job"].includes(action)) p.mount = "";
  return false;
}
var currents = /* @__PURE__ */ new WeakMap();
function sail(p, dt, ctx) {
  surveyReef(p, ctx);
  const cfg = tuning.spinner;
  let state2 = currents.get(p);
  if (!state2) {
    state2 = { impulse: null, inside: null, lantern: null };
    currents.set(p, state2);
  }
  p.startled = Math.max(0, p.startled - dt);
  p.spinGrace = Math.max(0, p.spinGrace - dt);
  p.surge = Math.max(0, p.surge - dt);
  if (state2.impulse) {
    const h = state2.impulse, t = Math.min(1, h.t + dt / 0.32);
    const reach3 = h.distance * ((1 - h.t) ** 2 - (1 - t) ** 2);
    ctx.move(p, h.x * reach3, h.z * reach3);
    h.t = t;
    if (t >= 1) state2.impulse = null;
  }
  const eddy = whirlpools.find((a) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < a.radius ** 2);
  if (!eddy) state2.inside = null;
  else if (p.spinGrace <= 0 && p.startled <= 0 && state2.inside !== eddy) {
    const d = dist(p, eddy), yaw = Number.isFinite(p.yaw) ? p.yaw : 0;
    const x = d > 1e-3 ? (p.x - eddy.x) / d : -Math.sin(yaw), z = d > 1e-3 ? (p.z - eddy.z) / d : -Math.cos(yaw);
    if (d > eddy.core) {
      const tug = dt * (0.45 + 2.7 * (eddy.radius - d) / (eddy.radius - eddy.core));
      ctx.move(p, -x * tug, -z * tug);
    } else {
      const loss = Math.ceil(cfg.damage * p.maxHp);
      p.hp = Math.max(cfg.floor, p.hp - loss);
      p.startled = cfg.wobble;
      p.spinGrace = cfg.grace;
      state2.inside = eddy;
      state2.impulse = { t: 0, distance: eddy.radius + 0.72 - d, x, z };
      p.catalog ??= {};
      p.catalog["trap:spinner"] = true;
      event(p, ctx, "startle");
      ctx.emit({ type: "notice", to: p.id, msg: "Startled! \xB7 " + eddy.name + " \xB7 Steer clear of the amber ring." });
    }
  }
  const beacon = lanterns.find((q) => dist(p, q) <= q.range);
  if (beacon && state2.lantern !== beacon) {
    p.surge = 6;
    p.catalog ??= {};
    const key2 = "relic:" + beacon.id, first = !p.catalog[key2];
    if (first) {
      p.catalog[key2] = true;
      p.catalog["creature:" + beacon.creature] = true;
      p.inv.shard = (p.inv.shard || 0) + 2;
      event(p, ctx, "quest");
    }
    ctx.emit({ type: "notice", to: p.id, msg: beacon.name + " \xB7 6 s tailwind" + (first ? " \xB7 +2 shards \xB7 " + beacon.creature + " discovered" : "") });
  }
  state2.lantern = beacon;
}
function throttle(p, dt) {
  const cfg = tuning.sailing;
  const full = p.moving && p.sprint && !p.startled && !p.fishing && !p.walkDistance;
  let burning = 0;
  if (full && p.boost > 1e-6) {
    burning = Math.min(p.boost, dt);
    p.boost = Math.max(0, p.boost - burning);
  } else if (!full) p.boost = Math.min(cfg.duration, p.boost + dt * cfg.duration / cfg.recharge);
  p.boosting = burning > 0;
  const burst = dt > 0 ? cfg.boost * burning / dt : 0;
  return (cfg.cruise + burst + (p.surge > 0 ? cfg.tailwind : 0)) * (p.comfort >= 2 ? 1.1 : 1);
}
function rideStep(p, dt, ctx) {
  dt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
  const sailing = p.zone === "sea";
  if (!sailing && !p.mount) return false;
  if (!sailing && (p.mode !== "farm" || !Object.hasOwn(speeds, p.mount))) {
    p.mount = "";
    return false;
  }
  if (sailing) sail(p, dt, ctx);
  const speed = sailing ? throttle(p, dt) : speeds[p.mount];
  if (p.moving && Number.isFinite(p.dx + p.dz)) {
    const step2 = Math.min(speed * dt, p.walkDistance > 0 ? p.walkDistance : Infinity);
    const wobble = sailing && p.startled > 0 ? 0.19 * Math.sin(16 * p.startled) * p.startled / tuning.spinner.wobble : 0;
    const c = Math.cos(wobble), s = Math.sin(wobble);
    ctx.move(p, (p.dx * c + p.dz * s) * step2, (p.dz * c - p.dx * s) * step2);
    p.yaw = Math.atan2(p.dx, p.dz) + wobble;
  }
  if (sailing && p.fishing && Math.hypot(p.x - p.fishing.fromX, p.z - p.fishing.fromZ) > 2) {
    p.fishing = null;
    ctx.emit({ type: "notice", to: p.id, msg: "Line slipped. Hold still until the bite." });
  }
  return true;
}

// backend/garden.mjs
var varieties = Object.keys(crops_default);
var supplies2 = [
  ...varieties.flatMap((k) => [k, crops_default[k].seed]),
  "apple",
  "honey",
  "fir",
  "bramble",
  "jam",
  "soup",
  "tea",
  "skewer",
  "chimes",
  "lantern",
  "sprig",
  "garland"
];
var campStock = { wood: "timber", meals: "meals", scrap: "scrap" };
var skills = ["Gardening", "Foraging", "Fishing", "Cooking", "Crafting"];
var amount = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
var stackLimit = 1e6;
var best = (a, b) => Math.max(amount(a), amount(b));
function discoveries(row, p) {
  const f = row.farm;
  if (!f.harvests) f.harvests = Object.fromEntries(varieties.filter((k) => amount(f.bag[k])).map((k) => [k, f.bag[k]]));
  let total2 = 0;
  for (const k of varieties) {
    const key2 = "harvest:" + k, n = best(f.harvests[k], p.counts[key2]);
    if (n) f.harvests[k] = p.counts[key2] = n;
    total2 += n;
  }
  if (total2) p.counts["harvest:*"] = best(total2, p.counts["harvest:*"]);
  for (const k of skills) {
    const key2 = k.toLowerCase();
    p.skills[key2] = best(p.skills[key2], f.skills[k]);
    f.skills[k] = Math.min(50, p.skills[key2]);
  }
  for (const k of Object.keys(villagers_default)) f.bonds[k] = p.bonds[k] = Math.min(5, best(f.bonds[k], p.bonds[k]));
  const tides = row.tasks.tides ??= { bag: { "Star seed": 2, "Sun seed": 1 }, book: [] };
  const book2 = /* @__PURE__ */ new Set([...tides.book || [], ...p.fishBook || []]);
  tides.book = [...book2];
  p.fishBook = catchList.filter((k) => book2.has(k));
  p.moonElk = !!(p.moonElk || tides["Moon elk"] || p.fishBook.length === catchList.length);
  if (p.moonElk) tides["Moon elk"] = true;
}
function bed(crop = "", age = 0, water2 = false) {
  if (!crop) return { crop: "", age: 0, days: 0, duration: 0, ready: false, water: false, color: "#6d422c" };
  if (!Object.hasOwn(crops_default, crop) || !Number.isFinite(age) || age < 0) throw Error("Invalid garden bed");
  const { days, duration: duration2, color } = crops_default[crop];
  return { crop, age: Math.min(duration2, age), days, duration: duration2, ready: age >= duration2, water: !!water2, color };
}
function importBeds(f, p, initial) {
  const reserve = p.gardenReserve || [];
  for (const [i, old] of f.plots.entries()) {
    const rest = old.partial && old.crop === old.partial.crop ? old.partial.seconds : 0;
    const incoming = bed(old.crop, (old.age ?? 0) * 12 + rest, old.water);
    const prev = p.plots[i];
    if (initial && prev?.crop) {
      if (!incoming.crop) continue;
      if (incoming.crop === prev.crop) {
        p.plots[i] = bed(prev.crop, Math.max(incoming.age, prev.age), incoming.water || prev.water);
        continue;
      }
      reserve.push(bed(prev.crop, prev.age, prev.water));
    }
    p.plots[i] = incoming;
  }
  for (let i = 0; reserve.length && i < p.plots.length; i++) {
    if (!p.plots[i].crop) p.plots[i] = reserve.shift();
  }
  if (reserve.length) p.gardenReserve = reserve;
  else delete p.gardenReserve;
}
function toHarbor(row, p, initial = false) {
  const f = row.farm, camp = row.tasks.camp;
  discoveries(row, p);
  for (const k of supplies2) {
    const held = amount(f.bag[k]) + amount(f.reserveStock?.[k]);
    const prior = k === "fir" ? amount(p.inv.fir) - amount(row.tasks.tides.bag?.Cedar) : p.inv[k];
    const n = initial ? best(held, prior) : held;
    if (n) p.inv[k] = n;
    else delete p.inv[k];
  }
  if (p.decor && !p.inv[p.decor]) p.decor = "";
  if (camp) {
    for (const [k, key2] of Object.entries(campStock)) {
      p.inv[key2] = initial ? best(camp[k], p.inv[key2]) : amount(camp[k]);
    }
    p.settlement.harvest = best(camp.harvest, p.settlement.harvest);
  }
  importBeds(f, p, initial);
  if (initial) toShores(row, p);
  return p;
}
function toShores(row, p) {
  const f = row.farm;
  discoveries(row, p);
  const reserve = {};
  for (const k of supplies2) {
    const n = amount(p.inv[k]);
    if (n) f.bag[k] = Math.min(n, stackLimit);
    else delete f.bag[k];
    if (n > stackLimit) reserve[k] = n - stackLimit;
  }
  if (Object.keys(reserve).length) f.reserveStock = reserve;
  else delete f.reserveStock;
  const camp = row.tasks.camp ??= { ammo: 8, gun: "Knife", kills: 0 };
  for (const [k, key2] of Object.entries(campStock)) camp[k] = amount(p.inv[key2]);
  camp.harvest = best(camp.harvest, p.settlement.harvest);
  for (const [i, q] of p.plots.entries()) {
    const b = f.plots[i] ??= {};
    const { crop, age, water: water2 } = bed(q.crop, q.age, q.water);
    Object.assign(b, { crop, age: Math.floor(age / 12), water: water2, tilled: !!(b.tilled || crop) });
    if (age % 12) b.partial = { crop, seconds: age % 12 };
    else delete b.partial;
  }
  return row;
}

// src/willow.js
var banners = {
  lagoon: { name: "Saltwater jade", color: "#218688", edge: "#7deaec", cost: {} },
  heather: { name: "Cloud lavender", color: "#694394", edge: "#dbadff", cost: { cloudBloom: 2, seaSilk: 1 } },
  sunrise: { name: "Kingfisher red", color: "#aa3553", edge: "#ffc070", cost: { Fireplum: 2, prismglass: 2 } },
  deep: { name: "Midnight tide", color: "#284a92", edge: "#a9e9ff", cost: { seaSilk: 3, tidePearl: 2 } },
  dawn: { name: "Lantern gold", color: "#c96926", edge: "#ffefaa", cost: { Sunmelon: 2, prismglass: 2, seaSilk: 2, tidePearl: 2 } }
};
var projects = [
  { id: "mirror", name: "Star mirror", icon: "Gem", cost: { ore: 2, prismglass: 2 }, detail: "Raise a brass star dial above the hearth." },
  { id: "canopy", name: "Moon silk canopy", icon: "Moon", cost: { seaSilk: 3, cloudBloom: 2, bramble: 3 }, detail: "String a silk valance and hanging lights between the rafters." },
  { id: "pond", name: "Tidal pools", icon: "Fish", cost: { tidePearl: 3, fish: 4, timber: 10 }, detail: "Build two pearl pools with leaping goldfish beside the lodge." }
];
var keepsakes = {
  pine: { name: "Pine wren", icon: "Feather", clue: "Take wood from the timber grove three times." },
  quarry: { name: "Amethyst moth", icon: "Gem", clue: "Salvage the quarry three times." },
  grove: { name: "Cider finch", icon: "Grape", clue: "Pick fruit at the orchard three times." },
  nets: { name: "Copper sailfish", icon: "Fish", clue: "Haul the nets three times." }
};
function initLodge(p) {
  const a = p.settlement;
  a.work ??= {};
  a.colors ??= {};
  a.finds ??= {};
  if (!Object.hasOwn(banners, a.banner) || !a.colors[a.banner]) a.banner = "lagoon";
  a.colors.lagoon = true;
  a.closed = a.closed === true;
}
function lodgeView(owner) {
  const a = owner.settlement;
  const trophies = Object.keys(guardianBook).filter((kind) => owner.bosses?.[kind] > 0);
  const gilded = trophies.filter((kind) => owner.inv["crest_" + kind] > 0);
  const choice = trophies.includes(a.featured) ? a.featured : trophies[0] || "";
  return {
    banner: a.banner,
    work: projects.filter((k) => a.work[k.id]).map((k) => k.id),
    finds: Object.keys(keepsakes).filter((k) => a.finds[k] >= 3),
    trophies,
    gilded,
    choice
  };
}
function hallOptions(p, e, option, buy) {
  const a = p.settlement, o = e.owner === p.id, h = e.lodge;
  if (!h) return;
  if (o) {
    for (const v of projects) {
      if (a.work[v.id]) option("built:" + v.id, v.name + " \xB7 Installed", v.detail, true);
      else buy("work:" + v.id, "Build " + v.name, v.detail, v.cost, () => {
        a.work[v.id] = true;
        return v.name + " installed.";
      });
    }
    for (const [id, v] of Object.entries(banners)) {
      const equip = () => {
        a.colors[id] = true;
        a.banner = id;
        return v.name + " raised.";
      };
      if (a.colors[id]) option("wear:" + id, v.name, id === a.banner ? "Flying now" : "Change your house colors", a.banner === id, equip);
      else buy("dye:" + id, "Weave " + v.name, "Permanent lodge colors", v.cost, equip);
    }
  }
  for (const [id, v] of Object.entries(keepsakes)) {
    const found = h.finds.includes(id);
    if (!found && !o) continue;
    option("find:" + id, v.name, found ? "On the mantel" : (a.finds[id] || 0) + "/3 \xB7 " + v.clue, true);
  }
  for (const kind of h.trophies) {
    const spec = guardianBook[kind], featured = h.choice === kind;
    option(
      "honor:" + kind,
      (h.gilded.includes(kind) ? "Gilded \xB7 " : "") + spec.trophy,
      (featured ? "On the high plinth" : o ? "Feature above your hearth" : spec.name) + " \xB7 " + spec.lore,
      !o || featured,
      () => {
        a.featured = kind;
        return spec.trophy + " takes the high plinth.";
      }
    );
  }
}

// src/estate.js
var visiting = /* @__PURE__ */ new WeakMap();
var leaveEstate = (p) => visiting.delete(p);
function estateOf(w, p) {
  const host = visiting.get(p);
  if (host && w.players.includes(host) && !host.settlement?.closed) return host;
  if (host) visiting.delete(p);
  return p;
}
function changeEstate(w, p, host) {
  if (!w.players.includes(host) || host !== p && host.settlement?.closed) return false;
  if (host === p) leaveEstate(p);
  else visiting.set(p, host);
  return true;
}
function closeEstate(w, p) {
  for (const q of w.players) if (visiting.get(q) === p) {
    leaveEstate(q);
    w.events?.push({ type: "notice", to: q.id, msg: "The gates closed. You are back on your own island." });
  }
}
function sameEstate(w, p, q) {
  return p.zone !== "settlement" || q.zone === "settlement" && estateOf(w, p) === estateOf(w, q);
}
function estateAudience(w, p, e) {
  if (e.zone !== "settlement" || e.to || !e.who) return true;
  const actor2 = w.players.find((q) => q.id === e.who);
  return !!actor2 && sameEstate(w, p, actor2);
}

// src/settlement.js
var { min: min2, max: max2, ceil: ceil2, floor: floor2 } = Math;
var count2 = (n) => Number.isSafeInteger(n) ? max2(0, min2(1e9, n)) : 0;
var confirmations = /* @__PURE__ */ new WeakMap();
var names = { timber: "Timber", scrap: "Scrap", meals: "Trail meal", Fireplum: "Fireplum", Moonpea: "Moonpea", Sunmelon: "Sunmelon", cloudBloom: "Cloudbloom", seaSilk: "Sea silk", prismglass: "Prism glass", tidePearl: "Tide pearl" };
var pricesAtMarket = { Fireplum: 7, Moonpea: 12, Sunmelon: 18, cloudBloom: 12, seaSilk: 7, prismglass: 8, tidePearl: 11 };
for (const [id, name] of Object.entries(names)) items[id] = { id, name, sell: pricesAtMarket[id] || 0 };
var buildings = {
  cabin: { name: "Cedar cabin", cost: { timber: 17 }, benefit: "Rest and pack a fresh trail meal.", yield: { meals: 1 }, seconds: 45 },
  mill: { name: "Windmill", cost: { timber: 10, scrap: 2 }, benefit: "Cut planks automatically.", yield: { timber: 4 }, seconds: 30 },
  planter: { name: "Planter", cost: { timber: 3 }, benefit: "Grow Fireplum, Moonpea, Sunmelon or Cloudbloom." },
  vault: { name: "Vault", cost: { timber: 5, scrap: 3 }, benefit: "Store scrap and earn crystals.", yield: { crystal: 4 }, seconds: 50 },
  tower: { name: "Watchtower", cost: { timber: 9, scrap: 4 }, benefit: "Collect crystals from the beacon.", yield: { crystal: 5 }, seconds: 55 },
  foundry: { name: "Foundry", cost: { timber: 8, ore: 3 }, benefit: "Smelt ore and salvage scrap.", yield: { ore: 1, scrap: 3 }, seconds: 45 },
  apiary: { name: "Apiary", cost: { timber: 5, apple: 2 }, benefit: "Collect honey and healing tonics.", yield: { honey: 2, potion: 1 }, seconds: 75 },
  kitchen: { name: "Field kitchen", cost: { timber: 7, fish: 1 }, benefit: "Supply meals for the next expedition.", yield: { meals: 2 }, seconds: 50 },
  glassworks: { name: "Glassblowing kiln", cost: { timber: 6, ore: 4, scrap: 3 }, benefit: "Blow prism glass for your star mirror and banners.", yield: { prismglass: 1 }, seconds: 80 },
  loom: { name: "Spindrift loom", cost: { timber: 8, bramble: 2, fish: 2 }, benefit: "Weave sea silk for the lodge canopy and banners.", yield: { seaSilk: 1 }, seconds: 75 },
  oyster: { name: "Pearl nursery", cost: { timber: 8, scrap: 4, fish: 3 }, benefit: "Cultivate tide pearls for pools and blue dyes.", yield: { tidePearl: 1 }, seconds: 110 },
  conservatory: { name: "Mist greenhouse", cost: { timber: 6, prismglass: 2, apple: 2 }, benefit: "Raise Cloudbloom for dyes without a planter.", yield: { cloudBloom: 1 }, seconds: 120 }
};
var seeds = { Fireplum: [50, 3], Moonpea: [80, 5], Sunmelon: [120, 8], cloudBloom: [95, 6] };
var resources = {
  pine: ["Chop pine", { timber: 5, fir: 1 }],
  quarry: ["Salvage stone", { scrap: 4, ore: 2 }],
  grove: ["Gather fruit", { apple: 2, bramble: 2 }],
  dock: ["Haul the nets", { fish: 2, scrap: 1 }]
};
var describe = (bag) => Object.entries(bag).map(([k, v]) => v + " \xD7 " + itemName(k)).join(" \xB7 ");
var canPay = (p, cost2) => Object.entries(cost2).every(([k, v]) => (p.inv[k] || 0) >= v);
var pay2 = (p, cost2, sign = 1) => {
  for (const [k, v] of Object.entries(cost2)) p.inv[k] = Math.max(0, Math.min(Math.max(1e9, p.inv[k] || 0), (p.inv[k] || 0) + sign * v));
};
var lot = (kind) => ({ kind, level: 1, age: 0, batches: 0, stock: 0, crop: "", water: false });
function initSettlement(p) {
  p.inv ??= {};
  p.inv.timber ??= 18;
  p.inv.scrap ??= 0;
  p.inv.meals ??= 0;
  p.settlement ??= { lots: Array(8).fill(null), harvest: 0, cooldowns: {} };
  p.settlement.cooldowns ??= {};
  initLodge(p);
  delete p.settlement.confirm;
  p.xp ??= 0;
  return p;
}
function restoreLots(p, pieces = []) {
  const lots = p.settlement.lots;
  const prices = { Foundation: 1, Wall: 2, Gate: 2, Roof: 1, Vault: 3, Planter: 1, Ramp: 1, Tower: 4 };
  const parts = {};
  function insert(kind) {
    const i = lots.indexOf(null);
    if (i < 0) return null;
    return lots[i] = lot(kind);
  }
  for (const q of pieces) {
    if (!q || !Object.hasOwn(prices, q.kind)) continue;
    pay2(p, { scrap: count2(q.stock) });
    const kind = { Vault: "vault", Tower: "tower", Planter: "planter" }[q.kind];
    const placed = kind && insert(kind);
    if (placed && Object.hasOwn(seeds, q.crop)) {
      placed.crop = q.crop;
      placed.water = !!q.water;
      const sec = seeds[q.crop][0];
      placed.age = min2(sec, max2(0, sec - (Number(q.at) || 0) / 1e3 + Date.now() / 1e3));
    }
    if (!placed) parts[q.kind] = (parts[q.kind] || 0) + 1;
  }
  while (parts.Gate && parts.Roof && parts.Wall >= 7 && insert("cabin")) {
    parts.Gate--;
    parts.Roof--;
    parts.Wall -= 7;
  }
  for (const [k, n] of Object.entries(parts)) pay2(p, { timber: prices[k] * n });
}
function importSettlement(p, camp = {}, pieces = []) {
  initSettlement(p);
  if (p.settlement.imported) return p;
  if (camp?.wood != null) p.inv.timber = count2(camp.wood);
  pay2(p, { meals: count2(camp?.meals), scrap: count2(camp?.scrap), bomb: floor2(count2(camp?.ammo) / 2) });
  p.settlement.harvest = count2(camp?.harvest);
  p.settlement.imported = true;
  if (Array.isArray(pieces)) restoreLots(p, pieces);
  return p;
}
var duration = (b) => b.kind === "planter" ? b.crop ? seeds[b.crop][0] : 0 : buildings[b.kind].seconds;
function tickSettlement(p, dt) {
  const e = p.settlement;
  if (!e) return;
  if (p.zone !== "settlement") leaveEstate(p);
  for (const key2 of Object.keys(e.cooldowns)) if ((e.cooldowns[key2] -= dt) <= 0) delete e.cooldowns[key2];
  for (const b of e.lots) {
    if (!b) continue;
    const seconds = duration(b);
    if (!seconds) continue;
    if (b.kind === "planter") {
      b.age = min2(seconds, b.age + dt * (1 + 0.25 * (b.level - 1)));
    } else if (b.batches < 3 && (b.kind !== "vault" || b.stock >= 5)) {
      b.age += dt;
      if (b.age >= seconds) {
        b.batches = min2(3, b.batches + floor2(b.age / seconds));
        b.age %= seconds;
      }
    }
  }
}
function settlementView(w, p) {
  if (p.zone !== "settlement") return {};
  const host = estateOf(w, p);
  const lots = host === p ? host.settlement.lots : host.settlement.lots.map((b) => b && { kind: b.kind, level: b.level, crop: b.crop, age: b.age });
  const visitors = w.players.filter((a) => a === p || !a.settlement?.closed).map((a) => ({
    id: a.id,
    name: a.name,
    home: a.zone === "settlement" && estateOf(w, a) === a
  }));
  return { estate: { owner: host.id, name: host.name, lots, visitors, lodge: lodgeView(host) } };
}
var view = (s) => s.estate || { name: s.self.name, owner: s.self.id, lots: s.self.settlement.lots, visitors: [] };
var siteKey = (q) => q.kind === "dock" ? "nets" : q.id;
function settlementPoints(s) {
  const lots = view(s).lots;
  const point2 = (x, z, id, name, range3 = 2.6) => ({ x, z, id, name, range: range3, action: "settle" });
  return [
    point2(0, 13, "board", "Island board"),
    point2(0, -18, "lodge", "Trophy lodge", 3.5),
    ...settlementPlots.map(({ x, z, id }) => {
      const b = lots[id], text = b ? buildings[b.kind].name + " \xB7 " + b.level : "Build \xB7 Plot " + (id + 1);
      return point2(x, z + 2.65, "plot" + id, text);
    }),
    ...settlementSites.map((q) => point2(q.x, q.z, siteKey(q), q.name, 2.95))
  ];
}
function choices2(s, q) {
  const p = s.self, e = view(s), own3 = e.owner === p.id, a = p.settlement;
  const rows = [];
  const option = (item, label2, detail, disabled, run) => rows.push({ action: "settle", id: q.id, item, label: label2, detail, disabled: !!disabled, run });
  const buy = (item, label2, description, cost2, run) => option(item, label2, description + " \xB7 " + describe(cost2), !canPay(p, cost2), () => {
    pay2(p, cost2, -1);
    return run();
  });
  if (q.id === "lodge") {
    hallOptions(p, e, option, buy);
    return rows;
  }
  if (q.id === "board") {
    if (own3) option(
      a.closed ? "open" : "close",
      a.closed ? "Welcome visitors" : "Close island gates",
      a.closed ? "Invite online travelers to visit again" : "Return guests to their homes and hide your island",
      false,
      (w) => {
        a.closed = !a.closed;
        if (a.closed) closeEstate(w, p);
        return a.closed ? "Gates closed. Only you can visit." : "Your island is open to visitors.";
      }
    );
    for (const person of e.visitors) {
      option(
        "visit:" + person.id,
        person.id === p.id ? "My island" : "Visit " + person.name,
        person.id === e.owner ? "You are here" : person.home ? "At home \xB7 Meet in person" : "Away \xB7 See lodge, gardens and trophies",
        person.id === e.owner,
        (w) => {
          const next = w.players.find((t) => t.id === person.id);
          if (!next || !changeEstate(w, p, next)) return "That island is no longer open.";
          return next === p ? "Welcome home." : "Visiting " + next.name + "\u2019s island.";
        }
      );
    }
    buy("reload", "Pack fire flasks", "Make two bombs", { scrap: 3 }, () => {
      pay2(p, { bomb: 2 });
      return "+2 fire flasks";
    });
    buy("cook", "Cook a trail meal", "Prepare supplies for battle", { timber: 1, fish: 1 }, () => {
      pay2(p, { meals: 2 });
      return "+2 meals";
    });
    buy("meal", "Share supper", "Restore 42 HP and gain +25% damage for 90s", { meals: 1 }, () => {
      p.hp = min2(p.maxHp, p.hp + 42);
      p.buff = min2(240, (p.buff || 0) + 90);
      return "Trail meal \xB7 +25% damage";
    });
    return rows;
  }
  const site = settlementSites.find((v) => siteKey(v) === q.id);
  if (site) {
    const [label2, loot] = resources[site.kind], remaining = ceil2(a.cooldowns[q.id] || 0);
    option("gather", label2, remaining ? "Ready in " + remaining + "s" : describe(loot), remaining, () => {
      a.cooldowns[q.id] = 15;
      pay2(p, loot);
      p.xp += 2;
      const n = count2(a.finds[q.id]);
      a.finds[q.id] = min2(3, n + 1);
      return "+" + describe(loot) + (n === 2 ? " \xB7 " + keepsakes[q.id].name + " discovered at your lodge!" : "");
    });
    return rows;
  }
  const id = settlementPlots.find((v) => "plot" + v.id === q.id)?.id;
  if (id === void 0) return rows;
  const b = e.lots[id];
  if (!own3) {
    const title = b ? buildings[b.kind].name + " \xB7 Level " + b.level : "Empty plot";
    option("look", title, b ? buildings[b.kind].benefit : "Return to your village at the board.", true);
  } else if (!b) {
    for (const [kind, v] of Object.entries(buildings)) {
      buy("build:" + kind, v.name, v.benefit, v.cost, () => {
        a.lots[id] = lot(kind);
        return v.name + " built";
      });
    }
  } else {
    const spec = buildings[b.kind];
    if (b.kind === "planter") {
      if (!b.crop) for (const [seed, [sec, n]] of Object.entries(seeds)) {
        option("plant:" + seed, "Plant " + itemName(seed), ceil2(sec / (1 + 0.25 * (b.level - 1))) + "s \xB7 " + n + " scrap", false, () => {
          b.crop = seed;
          b.age = 0;
          b.water = false;
          return itemName(seed) + " planted";
        });
      }
      else if (b.age < duration(b)) {
        const wait = ceil2((duration(b) - b.age) / (1 + 0.25 * (b.level - 1)));
        option("water", b.water ? "Growing " + itemName(b.crop) : "Water " + itemName(b.crop), wait + "s left" + (b.water ? "" : " \xB7 Save 15s and gain 2 scrap"), b.water, () => {
          b.water = true;
          b.age = min2(duration(b), b.age + 15);
          return "Planter watered";
        });
      } else option("pick", "Harvest " + itemName(b.crop), "Every fifth harvest grants a Crown shard.", false, () => {
        const loot = { [b.crop]: b.level, scrap: seeds[b.crop][1] + (b.water ? 2 : 0) + b.level - 1 };
        if (b.crop === "Fireplum") loot.bomb = b.level;
        if (b.crop === "Moonpea") loot.potion = b.level;
        if (b.crop === "Sunmelon") loot.meals = b.level;
        if (++a.harvest % 5 === 0) loot.shard = 1;
        pay2(p, loot);
        p.xp += 6;
        b.crop = "";
        b.age = 0;
        b.water = false;
        return "+" + describe(loot);
      });
    } else {
      const yieldBag = {};
      for (const [k, n] of Object.entries(spec.yield)) yieldBag[k] = n * b.level * (b.batches || 1);
      const locked = b.kind === "vault" && b.stock < 5;
      option("collect", "Collect \xB7 " + b.batches + "/3", b.batches ? describe(yieldBag) : locked ? "Deposit 5 scrap to earn crystals" : describe(yieldBag) + " in " + ceil2(spec.seconds - b.age) + "s", !b.batches, () => {
        b.batches = 0;
        pay2(p, yieldBag);
        return "+" + describe(yieldBag);
      });
      if (b.kind === "vault") {
        buy("store", "Deposit 5 scrap", b.stock + " stored", { scrap: 5 }, () => {
          b.stock += 5;
          return "Scrap stored";
        });
        option("withdraw", "Withdraw scrap", b.stock + " stored", !b.stock, () => {
          pay2(p, { scrap: b.stock });
          b.stock = 0;
          return "Vault emptied";
        });
      }
      if (b.kind === "cabin") option("rest", "Rest", "Fully restore health", p.hp >= p.maxHp, () => {
        p.hp = p.maxHp;
        return "Health restored";
      });
    }
    if (b.level < 3) {
      const cost2 = b.level === 1 ? { timber: 4, scrap: 2, crystal: 5 } : { timber: 8, scrap: 4, crystal: 10, ore: 2 };
      buy("upgrade", "Upgrade to level " + (b.level + 1), b.kind === "planter" ? "Faster growth and larger harvests" : "Increase production per cycle", cost2, () => {
        b.level++;
        p.xp += 8;
        return spec.name + " \xB7 Level " + b.level;
      });
    }
    if (!b.crop && !b.stock && !b.batches) {
      option("reclaim", "Reclaim building", "Recover base materials only", false, () => {
        a.confirm = id;
        confirmations.set(p, b);
        return "Select Confirm reclaim to remove this building.";
      });
      if (a.confirm === id) option("confirm", "Confirm reclaim", "Upgrade materials will be lost.", false, () => {
        pay2(p, spec.cost);
        a.lots[id] = null;
        delete a.confirm;
        return "Plot cleared";
      });
    }
  }
  return rows;
}
function settlementAct(w, p, msg) {
  if (p.zone !== "settlement" || p.travel || p.hp <= 0) return "Visit Willowstead by ferry.";
  const s = { self: p, ...settlementView(w, p) };
  const q = settlementPoints(s).find((o) => o.id === msg.id);
  if (!q || Math.hypot(p.x - q.x, p.z - q.z) > q.range + 0.2) return "Move closer to interact.";
  const choice = choices2(s, q).find((row) => row.item === msg.item && !row.disabled);
  if (!choice) return "Check your supplies and plot.";
  if (msg.item === "confirm" && confirmations.get(p) !== p.settlement.lots[p.settlement.confirm])
    return "Select Reclaim building first.";
  confirmations.delete(p);
  delete p.settlement.confirm;
  const response2 = choice.run(w);
  if (!msg.item.startsWith("visit:") && msg.item !== "reclaim") w.rewardCheckpoint = true;
  const type = msg.item === "gather" || msg.item === "pick" || msg.item === "collect" ? "harvest" : msg.item === "water" ? "water" : msg.item.startsWith("plant:") ? "plant" : msg.item.startsWith("visit:") || msg.item === "reclaim" ? "ui" : "craft";
  w.events?.push({ type, who: p.id, x: p.x, z: p.z, zone: p.zone });
  return response2;
}

// backend/convert.mjs
var count3 = (v, max7 = 1e9) => Number.isSafeInteger(v) ? Math.min(max7, Math.max(0, v)) : 0;
var classMap = ["Mage", "Knight", "Rogue", "Ranger"];
var aliases = {
  dace: "fish",
  carp: "fish",
  cod: "fish",
  skate: "fish",
  koi: "fish",
  stone: "ore",
  glass: "pearl",
  cap: "essence",
  ice: "essence"
};
var fish2 = ["Bellfin", "Rose carp", "Pearl skate", "Lantern eel", "Solar marlin", "Glacier cod"];
function profileOf(row) {
  if (!row || !Number.isSafeInteger(row.id) || row.id < 1) throw Error("Missing historical traveler");
  const name = row.name ?? row.username;
  if (typeof name !== "string" || !name.trim()) throw Error("Missing historical name");
  return { name: name.slice(0, 18), job: classMap[row.job] || "Knight", level: Math.max(1, count3(row.level, 20)) };
}
function convert(row, pieces = []) {
  const tasks = row.tasks ?? JSON.parse(row.mission_state || "{}");
  const farm2 = row.farm ?? (tasks?.homestead?.v === 1 ? tasks.homestead.farm : null);
  const tides = tasks?.tides?.bag || {};
  const p = initTown({ ...profileOf(row), xp: count3(row.xp), gear: count3(row.gear, 3) });
  if (farm2?.bag) p.inv = { bomb: 2 };
  p.inv.crystal = count3(count3(row.gold) + count3(farm2?.coins));
  for (const id of ["potion", "ore", "fish", "pearl", "scale", "essence", "shard"]) p.inv[id] = count3(row[id]);
  const add2 = (id, n) => {
    p.inv[id] = count3((p.inv[id] || 0) + count3(n));
  };
  for (const [key2, n] of Object.entries(farm2?.bag || {})) {
    if (Object.hasOwn(aliases, key2)) add2(aliases[key2], n);
    else if (Object.hasOwn(items, key2)) add2(key2, n);
  }
  for (const kind of fish2) add2("fish", tides[kind]);
  add2("fir", tides.Cedar);
  add2("ore", tides.Obsidian);
  add2("shard", tides.Prism);
  for (const id of Object.keys(p.bonds)) p.bonds[id] = count3(farm2?.bonds?.[id], 5);
  for (const id of Object.keys(p.skills)) {
    const legacy = id[0].toUpperCase() + id.slice(1);
    p.skills[id] = count3(farm2?.skills?.[legacy]);
  }
  for (const [i, plot] of p.plots.entries()) {
    const old = farm2?.plots?.[i];
    if (typeof old?.crop !== "string" || !Object.hasOwn(crops_default, old.crop)) continue;
    const { days, color, duration: duration2 } = crops_default[old.crop], age = 12 * count3(old.age, days);
    Object.assign(plot, { crop: old.crop, age, duration: duration2, days, water: !!old.water, ready: age >= duration2, color });
  }
  p.moonElk = !!tasks?.tides?.["Moon elk"];
  p.mount = row.ride ? p.moonElk ? "elk" : "stag" : "";
  p.fishBook = fish2.filter((name) => Array.isArray(tasks?.tides?.book) && tasks.tides.book.includes(name));
  importSettlement(p, tasks?.camp || {}, pieces);
  return p;
}

// ../vale/iona-kit.js
function ionaStance(p) {
  if (!p.catalog?.["bell:rescue"]) return "rest";
  const stance = p.catalog["iona:stance"];
  return stance === "guard" || stance === "rest" ? stance : "strike";
}
function ionaKit(p) {
  const guard = ionaStance(p) === "guard", court = !!p.catalog?.["bell:finale"];
  return {
    damage: (guard ? 7 : 12) + Math.min(5, (p.level || 1) - 1) + (court ? 4 : 0),
    heal: Math.round(p.maxHp * ((guard ? 25 : 20) + (court ? 5 : 0)) / 100),
    threshold: guard ? 0.55 : 0.35,
    boltCD: 2,
    healCD: guard ? 12 : 18,
    naval: court ? 12 : 8
  };
}

// src/iona.js
function ionaAct(w, p, stance) {
  if (!rescued(p)) return "Free Princess Iona in the Midnight Belfry first.";
  if (!["strike", "guard", "rest"].includes(stance)) return;
  if (ionaStance(p) !== stance) {
    p.catalog["iona:stance"] = stance;
    w.rewardCheckpoint = true;
  }
  return {
    strike: "Iona \xB7 Strike \xB7 I\u2019ll follow your lead.",
    guard: "Iona \xB7 Guard \xB7 Let me watch your back.",
    rest: "Iona \xB7 Rest \xB7 Call me when you need me."
  }[stance];
}

// src/drift.js
var drift = [
  { id: "buoy", x: -13, z: -137, story: "A watch stopped a minute before midnight." },
  { id: "quarry", x: -70, z: -199, story: "A lens case bears the seal of Glassfin." },
  { id: "kiln", x: 75, z: -217, story: "Cedar smoke drifts from the foundry." },
  { id: "prison", x: -23, z: -257, story: "Iona scratched three suns into the lid." },
  { id: "pilot", x: 25, z: -299, story: "A pilot\u2019s log records a hidden route behind the keep." }
];
function collectDrift(w, p, ctx) {
  if (p.zone !== "sea" || p.duel || p.fishing || !p.moving) return;
  for (const q of drift) {
    if (Math.abs(q.z - p.z) > 2.5 || Math.hypot(q.x - p.x, q.z - p.z) > 2.5 || p.catalog["drift:" + q.id]) continue;
    p.catalog["drift:" + q.id] = true;
    const full = drift.every((d) => p.catalog["drift:" + d.id]);
    p.inv.timber = (p.inv.timber || 0) + 2;
    p.inv.scrap = (p.inv.scrap || 0) + 1;
    if (full) p.inv.crystal += 30;
    w.rewardCheckpoint = true;
    ctx.emit({ type: "loot", zone: "sea", who: p.id, x: q.x, z: q.z, to: p.id });
    ctx.emit({ type: "notice", to: p.id, msg: q.story + " +2 timber \xB7 +1 scrap" + (full ? " \xB7 All cargo found! +30 crystals" : "") });
    return;
  }
}

// src/districts.js
var capital = { east: 135, north: -115, south: 20 };
var records = [
  [
    "brine",
    -88,
    0,
    "Brinewatch",
    "Anchor",
    "#137a92",
    "#7cdcc9",
    "Jory Della Eel Marn Tav Wren",
    "navy angler builder",
    "fish ore fir apple turnip pearl",
    "The drowned pilot",
    "A bronze sailor stands watch for the boat that carried his son away. Each winter a wet handprint appears on his sleeve.",
    "I stay behind when the ship leaves and return when it stops. What am I?",
    "The anchor|The sail|The helm",
    "A chain rises from the green water. A little brass compass hangs from the last link.",
    "Brass compass",
    "sonarFlare"
  ],
  [
    "saffron",
    -44,
    0,
    "Saffron Hill",
    "Wheat",
    "#b75c27",
    "#ffda72",
    "Anise Paz Winnie Fig Cress Tobin",
    "farm builder cloth",
    "turnip bramble carrot lettuce corn apple",
    "When bread takes flight",
    "Wind lifted the roof off the bakery. Someone has been dropping warm loaves onto every doorstep since.",
    "What makes the baker\u2019s dough rise without a gust of wind?",
    "Yeast|Salt|Flour",
    "A fledgling nesting in the mill carries one last roll to the baker.",
    "Goldfinch feather",
    "wardDraught"
  ],
  [
    "ribbon",
    44,
    0,
    "Ribbon Row",
    "Shirt",
    "#bf4168",
    "#ffb9cd",
    "Vela Kit Damask Roan Aida Merrin",
    "cloth colors gems",
    "bramble apple fir rose radish beet",
    "The last stitch",
    "A widow sewed a map into a coat. Her daughter can read every island but the one where her mother grew up.",
    "I have an eye but never see. What passed through the map?",
    "A needle|A button|A thimble",
    "You unpick a silver thread. Beneath it lies a tiny embroidered harbor.",
    "Silver skein",
    "attunement"
  ],
  [
    "keel",
    88,
    0,
    "Keelstrand",
    "Sailboat",
    "#1a6370",
    "#ecc682",
    "Rafe Echo Selkie Oren Lido Spar",
    "navy arms angler",
    "fir fish ore honey tomato scale",
    "A house for the tide",
    "Three families sheltered under an upturned hull when the sea took the first shipyard. The shipwrights still leave one hull unfinished.",
    "Which long timber forms the backbone of a ship?",
    "Keel|Bowsprit|Mast",
    "Sawdust streams through a seam in the keel, tracing three front doors on the sand.",
    "Driftwood key",
    "sonarFlare"
  ],
  [
    "moss",
    -88,
    -38,
    "Mossmere",
    "Leaf",
    "#23754e",
    "#a9e58b",
    "Sylvan Eve Hester Rush Fenn Dusk",
    "farm elixir angler",
    "honey fish pea lettuce bramble lavender",
    "The borrowed chorus",
    "A marsh singer traded her voice for a jar of sunlight. At night the reeds hum her songs back to her.",
    "I need no tongue to repeat the singer. What am I?",
    "An echo|A shadow|A lantern",
    "A ripple runs upstream. All along the bank the rushes sing in harmony.",
    "Reed whistle",
    "wardDraught"
  ],
  [
    "oak",
    -44,
    -38,
    "Oak & Iron",
    "Hammer",
    "#894832",
    "#efb972",
    "Corin Nail Nia Alby Bran Larch",
    "builder plate arms",
    "ore fir carrot apple pumpkin pepper",
    "The carpenter\u2019s debt",
    "The oldest tree holds the names of everyone who helped rebuild after the flood. There is room for one last name.",
    "Where would you count the years of a fallen oak?",
    "Growth rings|Moss patches|Leaf tips",
    "You find a name inside the first ring. The carpenter carved it before planting the tree.",
    "Heartwood stamp",
    "attunement"
  ],
  [
    "hour",
    0,
    -38,
    "Hourglass",
    "Clock",
    "#53489b",
    "#c5aaff",
    "Tess Dario Noon Rill Gwen Beck",
    "gems colors elixir",
    "ore essence fish tomato honey pea",
    "The hour between",
    "The clockmakers keep a thirteenth hour for people who missed their farewells. Tonight the tower has stopped.",
    "How many times do both hands meet in twelve hours, counting the start but not the end?",
    "Eleven|Twelve|Thirteen",
    "The hands slip past one another. An old sailor waves to someone only he can see.",
    "Lost minute",
    "attunement"
  ],
  [
    "kiln",
    44,
    -38,
    "Kiln Court",
    "Flame",
    "#a23237",
    "#ff976d",
    "Arden Tilda Soot Ferris Red Flintlock",
    "plate arms builder",
    "ore fir pepper cabbage beet fish",
    "A colder flame",
    "The armorers keep a flame that burns blue under ice. It dims whenever a sword is drawn in anger.",
    "Which part of a sword protects your fingers?",
    "Guard|Pommel|Point",
    "The flame roars. A smith quenches the last sword of the war and hangs it above the hearth.",
    "Tempered guard",
    "wardDraught"
  ],
  [
    "glass",
    88,
    -38,
    "Seaglass",
    "Gem",
    "#187982",
    "#70ede8",
    "Lapis Pasha Cleo Hart Linn Rio",
    "gems navy colors",
    "pearl essence ore honey bramble lily",
    "Light in pieces",
    "A prism made from wreck glass casts colors no one can name. The divers want to see the light their grandparents saw.",
    "Which beam splits into a rainbow through a prism?",
    "White light|Pure red|Pure blue",
    "Seven colors stretch over the roofs. For a moment you see ships sailing across the sky.",
    "Prism heart",
    "sonarFlare"
  ],
  [
    "heath",
    -88,
    -76,
    "Violet Heath",
    "Flower2",
    "#794598",
    "#dda2ee",
    "Thyme Vivi Ambrose June Aster Yarrow",
    "elixir farm cloth",
    "lavender bramble rose turnip honey strawberry",
    "The herbwife\u2019s oath",
    "The healers bury a flower for every fever they break. A purple field marks the winter they saved the entire port.",
    "I carry pollen and save summer in a honeycomb. Who am I?",
    "A bee|A moth|A worm",
    "The field stirs like a blanket. Beneath it, a sleepy hive wakes to a second spring.",
    "Wax flower",
    "wardDraught"
  ],
  [
    "snow",
    -44,
    -76,
    "Snowcap",
    "Snowflake",
    "#3565a0",
    "#baf2ff",
    "Eira Sol Nell Tundra Oona Birch",
    "plate cloth builder",
    "fir berry leek cabbage ore apple",
    "A promise in the snow",
    "A rescue team returns a coat to this post after every storm. The same coat is always dry by morning.",
    "Which shape hides in the branches of a perfect six-sided snow crystal?",
    "Hexagon|Pentagon|Octagon",
    "Six silver hooks catch the coat. The lining glows with banked embers.",
    "Ember lining",
    "wardDraught"
  ],
  [
    "zenith",
    0,
    -76,
    "Zenith",
    "Moon",
    "#433989",
    "#82cfff",
    "Altair Mirae Lyra Vega Amal Comet",
    "gems elixir arms",
    "essence honey ore melon lily lavender",
    "Letters from the dark",
    "Every clear night the watch lays out letters in lamps. Last night a new constellation spelled a reply.",
    "I grow from a crescent to a full disc, yet cast no light of my own. What am I?",
    "The moon|The sun|A torch",
    "A crescent blinks twice. The star charts record the first greeting from beyond the shoals.",
    "Star letter",
    "attunement"
  ],
  [
    "kite",
    44,
    -76,
    "Kitefields",
    "Wind",
    "#277863",
    "#ffee91",
    "Skye Teo Aya Kestrel Gale Birchie",
    "colors angler farm",
    "corn fish lettuce carrot squash apple",
    "The quiet race",
    "Two children built a kite large enough to tow their father\u2019s cart. Now it hovers over the hill without a breeze.",
    "What must you hold to keep a kite from flying away?",
    "The line|The tail|The sail",
    "A taut line leads down to a sleeping fox. It trots home pulling the cart.",
    "Fox ribbon",
    "sonarFlare"
  ],
  [
    "crown",
    88,
    -76,
    "Crown Vale",
    "Castle",
    "#813654",
    "#efcb6c",
    "Alma Regis Leonora Vale Thorn Willa",
    "arms plate",
    "scale ore apple pumpkin rose essence",
    "A throne for no one",
    "The first queen left her seat empty so that anyone could bring a grievance. Today the gilded chair faces a blank wall.",
    "An empty throne serves the whole city. Who should it face?",
    "The people|The gold vault|The crown",
    "The seat turns. An apprentice steps forward with a proposal to open the high road to all.",
    "Council seal",
    "attunement"
  ]
];
var trades2 = {
  cloth: ["Tailor", "Shirt"],
  plate: ["Armorer", "Shield"],
  arms: ["Weaponsmith", "Swords"],
  farm: ["Seed house", "Sprout"],
  navy: ["Boatyard", "Sailboat"],
  builder: ["Joiner", "Hammer"],
  angler: ["Tackle shop", "Fish"],
  elixir: ["Apothecary", "FlaskConical"],
  gems: ["Jeweler", "Gem"],
  colors: ["Dye house", "Flower2"]
};
var goods = [
  ["potion", 12, "Recover health"],
  ["sonarFlare", 26, "Boost fishing for 90 seconds"],
  ["ore", 12, "Forge equipment and furniture"],
  ["fish", 8, "Cook at the workshop"],
  ["fir", 21, "Build a dock or prepare a fire flask"],
  ["apple", 13, "Cook a Blush preserve"],
  ["wardDraught", 24, "Shield for 12 seconds"],
  ["essence", 14, "Brew a Pearl ward"],
  ["honey", 17, "Prepare tea or a sonar flare"],
  ["bramble", 8, "Brew a tonic"],
  ["pearl", 65, "Craft chimes and lunar bindings"],
  ["attunement", 46, "Increase damage against monsters for 180 seconds"],
  ["bomb", 18, "Ignite powder stores"],
  ["carrotSeed", 5, "Grow carrots for weapon bindings"]
];
var valuation = { fish: 3, ore: 5, fir: 11, apple: 7, pearl: 22, honey: 10, bramble: 4, essence: 4, scale: 8 };
var layouts = [
  [[-12, -10], [0, -12], [12, -10], [-12, 9], [0, 11], [12, 9]],
  [[-14, -6], [0, -11], [14, -6], [-14, 6], [0, 11], [14, 6]],
  [[-11, -12], [2, -10], [14, -8], [-14, 8], [-2, 10], [11, 12]]
];
var hats = ["bonnet", "straw", "chef", "cap", "crown", "sailor", "flower", "hood", "wizard"];
var lines2 = {};
var districts2 = records.map(([id, x, z, name, icon, dye, silk, names2, stores, needs, title, story2, riddle, options, ending, seal, prize], i) => {
  x = x / 44 * 54;
  z = z / 38 * 46;
  const types2 = stores.split(" "), layout = layouts[i % 3], requests = needs.split(" ");
  const merchants = names2.split(" ").map((person, j) => {
    const [u, v] = layout[j], side2 = Math.sign(v), need = requests[j];
    const type = types2[j], line2 = type ? lines2[type] ?? 0 : 0;
    if (type) lines2[type] = line2 + 1;
    const [stock2, price, detail] = goods[(i + (j - 3) * 5 + 28) % goods.length];
    const [shop, symbol] = type ? trades2[type] : ["Provisions", "ShoppingBag"];
    const amount2 = 1 + Number((i + j) % 3 === 1), pay3 = amount2 * (crops_default[need]?.sell || valuation[need]) + 8;
    return {
      id: id + j,
      ward: id,
      name: person,
      x: x + u,
      z: z + v - side2 * 2.9,
      side: side2,
      yaw: side2 > 0 ? Math.PI : 0,
      shop,
      symbol,
      stall: { x: x + u, z: z + v, w: 5.6, d: 3.4 },
      index: i * 6 + j,
      hat: hats[(i + j * 4) % hats.length],
      color: [dye, silk, "#ae5166", "#306287", "#459770", "#cb7246"][(i * 2 + j) % 6],
      boutique: type ? type + (line2 % 4 ? "-" + line2 % 4 : "") : "",
      stock: stock2,
      price,
      detail,
      need,
      amount: amount2,
      pay: pay3,
      bit: 1 << j
    };
  });
  const side = i % 2 ? 1 : -1, back = i % 4 < 2 ? 1 : -1;
  return {
    id,
    x,
    z,
    name,
    icon,
    dye,
    silk,
    title,
    story: story2,
    riddle,
    choices: options.split("|"),
    ending,
    seal,
    prize,
    merchants,
    tower: { x, z, w: 3.5, d: 3.5 },
    beacon: { id, x, z: z + 2.8, name, range: 2.6, action: "district" },
    cache: { id: id + "-cache", x: x + side * 18, z: z + back * 15, name: "Buried parcel", range: 2, action: "district" },
    clue: (back > 0 ? "South" : "North") + (side > 0 ? "east" : "west") + " grove \xB7 Look for three glowing stones."
  };
});
var traders = districts2.flatMap((d) => d.merchants);
var districtSolids = districts2.flatMap((d) => [d.tower, ...d.merchants.map((m) => m.stall)]);
var districtPoints = districts2.flatMap((d) => [
  d.beacon,
  ...d.merchants.map(({ id, x, z, name }) => ({ id, x, z, name, npc: true, range: 2.65, action: "district" })),
  d.cache
]);
var districtAt = (id) => districts2.find((d) => d.id === id || d.cache.id === id || d.merchants.some((m) => m.id === id));
var districtFlags = (p, d) => (p.wardBook?.[d.id] || 0) & 255;
var orders = (p, d) => d.merchants.filter((m) => districtFlags(p, d) & m.bit).length;
var cacheVisible = (p, d) => (districtFlags(p, d) & 192) === 64;
function addDistrictPoints(list, p) {
  for (const [index2, d] of districts2.entries()) {
    if (Math.abs(p.x - d.x) > 29 || Math.abs(p.z - d.z) > 27) continue;
    const i = index2 * 8;
    for (let j = 0; j < 7; j++) list.push(districtPoints[i + j]);
    if (cacheVisible(p, d) && Math.hypot(p.x - d.cache.x, p.z - d.cache.z) < 4) list.push(d.cache);
  }
}
var grant = (p, item, n = 1) => {
  p.inv[item] = Math.max(p.inv[item] || 0, Math.min(1e9, (p.inv[item] || 0) + n));
};
var priceFor = (p, d, m) => m.price - Number(!!(districtFlags(p, d) & 64)) * Math.floor(m.price * 0.1);
function districtAct(p, { id, item }, go) {
  if (p.zone !== "harbor" || p.mode !== "farm" || p.duel || p.travel || p.hp <= 0) return "Visit the harbor in Explore mode.";
  const home = id === "honeybell";
  const d = districtAt(id);
  if (item === "coach") {
    if (!home && (!d || id !== d.id || !(districtFlags(p, d) & 64))) return "Restore this beacon first.";
    const q = home ? { x: 0, z: 5 } : d.beacon;
    go("harbor", q.x, q.z);
    return home ? "Honeybell Square" : d.name + " \xB7 Beacon passage";
  }
  const point2 = districtPoints.find((q) => q.id === id);
  if (!d || !point2 || Math.hypot(point2.x - p.x, point2.z - p.z) > point2.range + 0.15 && !inEarshot(p, point2)) return "Move closer to interact.";
  const flags2 = districtFlags(p, d);
  const mark2 = (bit) => {
    p.wardBook ??= {};
    p.wardBook[d.id] = flags2 | bit;
  };
  if (id === d.id) {
    if (flags2 & 64) return "Beacon already restored.";
    if (orders(p, d) < 2) return "Complete two local orders first.";
    if (item !== "answer0") return "The beacon stays dark. Try another answer.";
    mark2(64);
    grant(p, "crystal", 20);
    p.xp += 24;
    return d.seal + " collected \xB7 +20 crystals \xB7 +24 XP";
  }
  if (id === d.cache.id) {
    if (item !== "unearth" || !cacheVisible(p, d)) return "The parcel is sealed.";
    mark2(128);
    grant(p, d.prize);
    grant(p, "crystal", 10);
    return "Buried parcel recovered \xB7 +10 crystals and supplies";
  }
  const m = d.merchants.find((q) => q.id === id);
  if (item === "order") {
    if (flags2 & m.bit) return "Order already filled.";
    if (!(p.inv[m.need] >= m.amount)) return "Bring the requested goods.";
    p.inv[m.need] -= m.amount;
    grant(p, "crystal", m.pay);
    mark2(m.bit);
    p.xp += 8;
    return m.name + " thanks you \xB7 +" + m.pay + " crystals \xB7 +8 XP";
  }
  if (item === "buy-" + (p.wardSerial || 0) && !m.boutique) {
    const price = priceFor(p, d, m);
    if (!(p.inv.crystal >= price) || (p.inv[m.stock] || 0) >= 1e9) return "Check your crystals and carrying capacity.";
    p.inv.crystal -= price;
    grant(p, m.stock);
    p.wardSerial = (p.wardSerial || 0) + 1;
    return "Goods collected \xB7 \u2212" + price + " crystals";
  }
  return "That offer has expired.";
}

// src/frontier.js
var stories = {
  rime: {
    town: "Bellglass",
    cave: { x: -16, z: -14 },
    badge: "Bellkeeper",
    quest: "A song under the ice",
    cast: [["Edda", "Bell ringer"], ["Tove", "Ice pilot"], ["Orri", "Glacier keeper"]],
    sites: ["Low bell", "High bell", "Echo bell"],
    line: "Last night the glacier answered our bells. This morning all three fell silent. Can you play our harbor call?",
    clue: "Ring the low bell in the west, let its echo answer from the east, then strike the high bell in the north.",
    reveal: "Hear the fourth note? Follow it northwest to the hollow in the glacier. I have marked the way.",
    thanks: "Every watch now opens with your three notes. Even Skadi knows the tune.",
    side: "I chart the ice shelf for the winter ferry. Bring me a reading from the Rimegate survey beacon.",
    proof: "Sail through the offshore survey mark at Rimegate.",
    can: (p) => !!p.catalog?.["relic:rime"],
    sideEnd: "A clean passage through the ice. Take these for a rough crossing."
  },
  cinder: {
    town: "Ash Quay",
    cave: { x: 16, z: -15 },
    badge: "Fire tender",
    quest: "The breathing mountain",
    cast: [["Soot", "Furnace master"], ["Mirra", "Glassblower"], ["Oren", "Kiln keeper"]],
    sites: ["Intake valve", "Quench valve", "Exhaust valve"],
    line: "The mountain has a pulse. Three breaths in, one cool breath down, two hot breaths out. Our pipes burst when that rhythm changed.",
    clue: "Set the intake to three, the quench to one and the exhaust to two. The steam whistles at the right pressure.",
    reveal: "The steam has cleared. Look northeast for the black arch Varka left in the lava.",
    thanks: "The ovens are lit again. The first glass lantern in the window is yours.",
    side: "My apprentice has a new lens mold. Two pieces of ore will save us a voyage to Honeybell.",
    proof: "Deliver 2 ore. Gather it at the Lumen vein in Lumina Harbor.",
    cost: { ore: 2 },
    sideEnd: "Two lenses from a single pour. You have a glassblower\u2019s eye for ore."
  },
  falls: {
    town: "Reedhaven",
    cave: { x: -12, z: -15 },
    badge: "Reed guardian",
    quest: "The last three nests",
    cast: [["Lumi", "Nest warden"], ["Kai", "River guide"], ["Koa", "Falls keeper"]],
    sites: ["Fern nest", "Sky nest", "Pool nest"],
    line: "A wall of spray swept the hatchlings away. Listen for three small calls along the river.",
    clue: "Shelter the hatchlings at all three nests. Each needs a different shelter. Read the tracks before you choose.",
    reveal: "All three are warm. See where the birds fly through the northwest curtain of water? There is a trail behind it.",
    thanks: "The chicks are gliding from the palms now. Their first flight traced your route.",
    side: "The river folk have a story about an emerald fish. Show me a catch record from Fern Falls so I can settle a bet.",
    proof: "Log an Emerald arowana at Fern Falls. You keep the fish.",
    can: (p) => p.angling?.best?.[13] > 0,
    sideEnd: "Exactly the color of the canopy. I owe my sister dinner."
  },
  solar: {
    town: "Daybreak",
    cave: { x: 13, z: -13 },
    badge: "Light bearer",
    quest: "Noon at midnight",
    cast: [["Idris", "Mirror maker"], ["Zia", "Pearl diver"], ["Sahir", "Court keeper"]],
    sites: ["Dawn mirror", "Noon mirror", "Dusk mirror"],
    line: "The old court only appears in the light of three mirrors. Turn them until all three shine together.",
    clue: "Either outer mirror reverses its own light and the center beam. The noon mirror only changes itself. Watch the three lights.",
    reveal: "Follow the merged beam northeast. The sand has pulled away from a staircase beneath the court.",
    thanks: "We can read the old mosaic again. Its last panel was blank, so I added your paw print.",
    side: "There is a gap in my mother\u2019s crown. I need three pearls to finish stringing it before the sunrise ceremony.",
    proof: "Deliver 3 pearls. Each successful shoal catch brings one.",
    cost: { pearl: 3 },
    sideEnd: "It catches every ray. The court can have its gold. I wanted this moment."
  },
  orbit: {
    town: "Little Zenith",
    cave: { x: 0, z: -18 },
    badge: "Star navigator",
    quest: "A missing constellation",
    cast: [["Nova", "Sky cartographer"], ["Lyra", "Lens grinder"], ["Taro", "Orrery keeper"]],
    sites: ["West telescope", "Polar telescope", "East telescope"],
    line: "A constellation vanished. Three telescopes still hold the old coordinates, but the labels have blown away.",
    clue: "The moon rises in the east. The sun belongs opposite it. A single star holds still in the north.",
    reveal: "That empty patch between the stars is a keyhole. Head due north to the observatory beneath the hill.",
    thanks: "Vesper\u2019s orbit is steady. I named the smallest star after your ship.",
    side: "I want to polish a lens that sees the heart of a giant. Show me the records of three different guardians.",
    proof: "Defeat 3 different guardians anywhere in Lumina.",
    can: (p) => Object.values(p.bosses || {}).filter((n) => n > 0).length >= 3,
    sideEnd: "I can see three new stars through this glass. Each has the color of a guardian."
  }
};
var directions = ["west", "north", "east"];
var circuits = {
  rime: [[-14, 2], [6, -9], [14, 1]],
  cinder: [[-10, 6], [0, -18], [17, -3]],
  falls: [[-15, -2], [-6, -12], [11, 6]],
  solar: [[-12, -6], [5, -17], [12, -6]],
  orbit: [[-17, 4], [0, -6], [17, 4]]
};
var outer = Object.fromEntries(Object.entries(stories).map(([id, data2]) => [id, {
  ...data2,
  id,
  boss: outports[id].boss,
  name: outports[id].name,
  guardian: outports[id].guardian,
  icon: outports[id].icon,
  npcs: data2.cast.map(([name, role], i) => ({ id: id + "-" + ["guide", "helper", "keeper"][i], name, role, x: [-3.33, 3.33, -12][i], z: 17.7 })),
  sites: data2.sites.map((name, i) => ({ id: id + "-" + directions[i], name, key: directions[i], x: circuits[id][i][0], z: circuits[id][i][1] }))
}]));
var caveOpen = (p, port) => Object.hasOwn(outer, port) && p.frontier?.[port]?.open === true;
var empty = () => ({ taken: false, solved: false, open: false, helped: false, claimed: false, marks: [0, 0, 0], step: 0 });
function initFrontier(p) {
  const saved2 = p.frontier;
  p.frontier = Object.fromEntries(Object.keys(outer).map((port) => {
    const a = saved2?.[port], q = empty();
    q.receipt = Number.isSafeInteger(a?.receipt) && a.receipt >= 0 ? a.receipt : 0;
    q.shops = Array.from({ length: 8 }, (_, i) => {
      const stage = a?.shops?.[i];
      return Number.isInteger(stage) && stage >= 0 && stage <= 4 ? stage : 0;
    });
    if (a) {
      q.claimed = a.claimed === true;
      q.helped = a.helped === true;
      q.open = q.claimed || a.open === true;
      q.solved = q.open || a.solved === true;
      q.taken = q.solved || a.taken === true;
      if (q.taken) q.marks = q.marks.map((_, i) => q.solved || a.marks?.[i] === 1 ? 1 : 0);
      q.step = q.marks.reduce((sum, n) => sum + n, 0);
      if (q.step === 3) q.solved = true;
    }
    return [port, q];
  }));
  return p;
}
function frontierPoints(s) {
  const p = s.self, d = outer[p.zone];
  if (!Object.hasOwn(outer, p.zone) || p.duel) return [];
  const points2 = d.npcs.map(({ id, name, x, z, role }) => ({ action: "frontier", id, name, x, z, role, npc: true, range: 2.65 }));
  if (p.frontier?.[p.zone]?.taken && !caveOpen(p, p.zone))
    for (const q of d.sites) points2.push({ ...q, action: "frontier", range: 2.3 });
  return points2;
}
function frontierHint(p) {
  if (!Object.hasOwn(outer, p.zone)) return "";
  const d = outer[p.zone], a = p.frontier?.[d.id] || empty();
  if (!a.taken) return "Speak to " + d.npcs[0].name + " on the quay";
  if (!a.solved) return d.quest + " \xB7 " + a.step + "/3";
  if (!a.open) return "Ask " + d.npcs[2].name + " about the hidden cave";
  if (!p.bosses?.[d.boss]) return "Find the cave \xB7 Defeat " + d.guardian.split(" \xB7 ")[0];
  if (!a.claimed) return "Return to " + d.npcs[2].name + " for your badge";
  return a.helped ? d.badge + " \xB7 Both quests complete" : "Help " + d.npcs[1].name + " on the quay";
}
function canHelp(p, d) {
  return d.cost ? Object.entries(d.cost).every(([id, n]) => (p.inv?.[id] || 0) >= n) : d.can(p);
}
var order = [0, 2, 1];
var choices3 = {
  rime: ["Ring the bell"],
  cinder: ["One breath", "Two breaths", "Three breaths"],
  falls: ["Build a dry perch", "Weave a warm cradle", "Float a reed raft"],
  solar: ["Turn the mirror"],
  orbit: ["Moon", "Sun", "Star"]
};
function siteOptions(d, a, i) {
  if (a.solved || !a.taken || a.marks[i] && d.id !== "solar" && d.id !== "rime") return [];
  return choices3[d.id].map((label2, j) => ({ label: label2, item: "set-" + a.marks.join("") + "-" + j }));
}
function tune(d, a, i, item) {
  const option = siteOptions(d, a, i).findIndex((q) => q.item === item);
  if (option < 0) return "Check the current pattern in your log.";
  const key2 = d.id;
  if (key2 === "rime" && order[a.step] !== i) {
    a.marks = [0, 0, 0];
    a.step = 0;
    return "The ice fell quiet. Begin again with the low bell in the west.";
  }
  if (key2 === "cinder" && option !== [2, 0, 1][i]) return "The pipes are rattling. Check the furnace rhythm.";
  if (key2 === "falls" && option !== [0, 1, 2][i]) return "The chick turns away. Look again at its tracks.";
  if (key2 === "orbit" && option !== [1, 2, 0][i]) return "The instrument cannot hold that object in view.";
  if (key2 === "solar") {
    a.marks[i] ^= 1;
    if (i !== 1) a.marks[1] ^= 1;
  } else a.marks[i] = 1;
  a.step = a.marks.reduce((sum, n) => sum + n, 0);
  a.solved = a.step === 3;
  if (a.solved) return d.quest + " \xB7 Seek " + d.npcs[2].name + " on the quay.";
  return d.sites[i].name + " \xB7 " + a.step + " / 3";
}
function award(w, p, d, ctx, kind) {
  w.rewardCheckpoint = true;
  const side = kind === "helped", first = kind === "open";
  const items2 = first ? { crystal: 12, potion: 2 } : side ? { shard: 3, crystal: 10 } : { raidDust: 5, crystal: 30 };
  for (const [id, n] of Object.entries(items2)) p.inv[id] = (p.inv[id] || 0) + n;
  p.xp += first ? 40 : side ? 35 : 90;
  ctx.progress?.(p, "quest", d.id + "-" + kind);
  ctx.emit?.({ type: "quest", to: p.id, who: p.id, zone: p.zone, x: p.x, z: p.z });
}
function frontierAct(w, p, msg, ctx) {
  if (p.duel || p.arena || p.travel || !(p.hp > 0) || !Object.hasOwn(outer, p.zone)) return;
  const q = frontierPoints({ self: p }).find((q2) => q2.id === msg.id);
  if (!q || !(Math.hypot(p.x - q.x, p.z - q.z) <= q.range + 0.12 || inEarshot(p, q))) return "Move closer to interact.";
  const d = outer[p.zone], a = p.frontier?.[p.zone];
  if (!a) return;
  const item = msg.item;
  if (q.id === d.npcs[0].id && item === "begin" && !a.taken) {
    a.taken = true;
    ctx.emit?.({ type: "talk", to: p.id, who: p.id, zone: p.zone, x: q.x, z: q.z });
    return d.quest + " \xB7 Three sites marked on your chart.";
  }
  if (q.id === d.npcs[1].id && item === "help" && !a.helped) {
    if (!canHelp(p, d)) return d.proof;
    for (const [id, n] of Object.entries(d.cost || {})) p.inv[id] -= n;
    a.helped = true;
    award(w, p, d, ctx, "helped");
    return d.town + " friend \xB7 +10 crystals \xB7 +3 shards \xB7 +35 XP";
  }
  if (q.id === d.npcs[2].id) {
    if (item === "reveal" && a.solved && !a.open) {
      a.open = true;
      award(w, p, d, ctx, "open");
      return "Hidden cave charted \xB7 +12 crystals \xB7 +2 potions \xB7 +40 XP";
    }
    if (item === "claim" && a.open && !a.claimed && p.bosses?.[d.boss] > 0) {
      a.claimed = true;
      award(w, p, d, ctx, "claimed");
      return d.badge + " \xB7 +30 crystals \xB7 +5 raid dust \xB7 +90 XP";
    }
  }
  const i = d.sites.findIndex((r) => r.id === q.id);
  if (i >= 0 && a.taken && !a.solved) {
    const text = tune(d, a, i, item);
    ctx.emit?.({ type: a.solved ? "quest" : "gather", to: p.id, who: p.id, zone: p.zone, x: q.x, z: q.z });
    return text;
  }
  return frontierHint(p);
}

// src/district-path.js
var adjacent = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function heapPush(heap, node) {
  let i = heap.length;
  while (i > 0) {
    const parent = i - 1 >> 1;
    if (heap[parent].score <= node.score) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = node;
}
function heapPop(heap) {
  const first = heap[0], last = heap.pop();
  if (heap.length) {
    let i = 0;
    while (i * 2 + 1 < heap.length) {
      let j = i * 2 + 1;
      if (j + 1 < heap.length && heap[j + 1].score < heap[j].score) j++;
      if (last.score <= heap[j].score) break;
      heap[i] = heap[j];
      i = j;
    }
    heap[i] = last;
  }
  return first;
}
function streetPath(p, end, free) {
  if (!Number.isFinite(end.x + end.z)) return [];
  const x = Math.round(p.x * 2), z = Math.round(p.z * 2);
  const key2 = (x2, z2) => x2 * 512 + z2;
  const start2 = { x, z, cost: 0, score: 0, id: key2(x, z) };
  const tx = end.x * 2, tz = end.z * 2;
  const frontier2 = [start2], seen = /* @__PURE__ */ new Set(), bestCost = /* @__PURE__ */ new Map([[start2.id, 0]]), blocked = /* @__PURE__ */ new Set();
  const goal = Math.max(0.64, 1.36 * (end.range || 0));
  let best2 = start2, error = Math.hypot(x - tx, z - tz);
  for (let n = 0; frontier2.length && n < 6e3; n++) {
    const a = heapPop(frontier2);
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    const d = Math.hypot(a.x - tx, a.z - tz);
    if (d < error) {
      best2 = a;
      error = d;
    }
    if (d < goal) break;
    for (const [u, v] of adjacent) {
      const x2 = a.x + u, z2 = a.z + v, id = key2(x2, z2);
      if (seen.has(id) || blocked.has(id)) continue;
      const cost2 = a.cost + (u && v ? Math.SQRT2 : 1);
      if (bestCost.get(id) <= cost2) continue;
      if (!free(x2 / 2, z2 / 2)) {
        blocked.add(id);
        continue;
      }
      if (u && v && (!free(x2 / 2, a.z / 2) || !free(a.x / 2, z2 / 2))) continue;
      const dx = Math.abs(x2 - tx), dz = Math.abs(z2 - tz);
      const score2 = cost2 + 1.14 * (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz));
      bestCost.set(id, cost2);
      heapPush(frontier2, { x: x2, z: z2, id, cost: cost2, score: score2, prev: a });
    }
  }
  const steps = [];
  for (let a = best2; a.prev; a = a.prev) steps.push({ x: a.x / 2, z: a.z / 2 });
  return steps.reverse();
}

// src/depth-plan.js
var route = {
  // Expedition, ambusher, lieutenant, guardian, trap element, branch objective.
  orchid: ["Mothglass Canopy", "wolf", "wisp", "briar", "petal", "Gather pollen"],
  ember: ["Vault of Cinders", "brawler", "sapper", "colossus", "artillery", "Disarm fuse"],
  caldera: ["Sundered Orrery", "wisp", "wolf", "breaker", "fissure", "Align crystal"],
  frost: ["Midwinter Belfry", "wolf", "wolf", "yule", "hail", "Ring bell"],
  gale: ["Meridian Engine", "sapper", "brawler", "admiral", "cannon", "Wind gear"],
  lagoon: ["Sunken Sanctuary", "ray", "wisp", "oracle", "tide", "Tune shell"],
  rime: ["Catacombs of Hoarfrost", "wolf", "wisp", "rimelord", "hail", "Thaw seal"],
  cinder: ["The Ember Kilns", "sapper", "brawler", "cinderlord", "fissure", "Vent furnace"],
  falls: ["Underfall Grotto", "ray", "wolf", "fallslord", "tide", "Divert flow"],
  solar: ["Temple of Noon", "wisp", "sapper", "solarlord", "bloom", "Focus lens"],
  orbit: ["The Broken Ephemeris", "wisp", "ray", "orbitlord", "vortex", "Anchor star"]
};
function makePlan(port, tier, index2) {
  const [name, ambusher, lieutenant, guardian, burst, objective] = route[port];
  let seed = port.split("").reduce((a2, c) => Math.imul(a2, 31) + c.charCodeAt(0), tier);
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const rooms = [], areas = [], links = [];
  function room(x, z, name2, r = 2) {
    const q = { x, z, name: name2, r };
    rooms.push(q);
    areas.push({ x, z, w: r * 2, d: r * 2 });
    return q;
  }
  function link(u, v, width2 = 4) {
    links.push({ x: u.x, z: u.z, to: v });
    areas.push({
      x: (u.x + v.x) / 2,
      z: (u.z + v.z) / 2,
      w: Math.abs(u.x - v.x) || width2,
      d: Math.abs(u.z - v.z) || width2
    });
  }
  const sign = (index2 + Math.floor((tier - 1) / 2)) % 2 ? -1 : 1;
  const a = sign * (tier % 2 ? 18 : 12), b = -sign * (rand() < 0.5 ? 18 : 12);
  const landing = room(0, 18, "Landing", 3);
  const cells = [];
  for (const z of [18, 11]) for (let x = -18; x <= 18; x += 6)
    cells.push(x === 0 && z === 18 ? landing : room(x, z, "Junction"));
  const plate = cells.find((q) => q.x === a && q.z === 11);
  plate.name = "Rune plate";
  const edges = [], component = cells.map((_, i) => i), degree = cells.map(() => 0);
  for (let i = 0; i < 14; i++) {
    if (i % 7 !== 6) edges.push([i, i + 1, rand()]);
    if (i < 7) edges.push([i, i + 7, rand()]);
  }
  let shortcut = tier <= 2;
  for (const [i, j] of edges.sort((a2, b2) => a2[2] - b2[2])) {
    const from = component[i], to = component[j];
    if (from === to) {
      if (!shortcut) continue;
      shortcut = false;
    }
    for (let k = 0; k < 14; k++) if (component[k] === from) component[k] = to;
    link(cells[i], cells[j]);
    degree[i]++;
    degree[j]++;
  }
  const count4 = guardian.endsWith("lord") ? Math.ceil((tier + 2) / 2) : Math.max(0, tier - 2);
  const exposed = port === "cinder" || port === "solar";
  const choices4 = cells.filter((q) => q !== landing && q !== plate && (!exposed || q.z <= 15)), runes = [];
  for (let i = 0; i < count4; i++) {
    const origin = runes.at(-1) || landing;
    const cost2 = (q) => degree[cells.indexOf(q)] * 60 + Math.hypot(q.x - origin.x, q.z - origin.z);
    choices4.sort((a2, b2) => cost2(a2) - cost2(b2));
    const { x, z } = choices4.shift();
    runes.push({ id: "rune-" + i, x, z, name: objective + " " + (i + 1), hold: port === "rime" ? 1.65 : port === "solar" ? 0.85 : 0 });
  }
  const watch2 = room(a, 0, "Watch", 3), shrine = room(0, 0, "Wayshrine", 3);
  const warden = room(b, 0, "Warden", 4), span = room(b, -12, "Span", 3);
  const crossing2 = room(0, -12, "Keyway", 3), boss2 = room(0, -29, "Sanctum", 9);
  link(plate, watch2, 6);
  const dogleg = rand() < 0.5 ? -4 : 4;
  const turn = room(a / 2, 0, "Turn"), spur = room(a / 2, dogleg, "Switchback");
  const end = room(0, dogleg, "Bend");
  link(watch2, turn);
  link(turn, spur);
  link(spur, end);
  link(end, shrine);
  if (tier < 3) link(turn, shrine);
  link(shrine, warden, 6);
  link(warden, span, 6);
  link(span, crossing2, 6);
  link(crossing2, boss2, 6);
  const bend = room(sign * (rand() < 0.5 ? 12 : 14), -12, "Aqueduct");
  const branch = room(bend.x, -18, "Sluice");
  const head = room(21 * sign, -18, "Headgate", 3);
  const pier = room(29 * sign, -18, "Spillway", 3);
  const spring = room(29 * sign, -26 - tier % 3 * 3, "Tidewell", 4);
  link(crossing2, bend);
  link(bend, branch);
  link(branch, head);
  link(head, pier);
  link(pier, spring);
  const balcony = room(-28 * sign, 0, "Watch gallery", 4);
  link(warden, balcony, 5);
  const gates = [{ x: a, z: 5.5 }, { x: b, z: -6 }, { x: 0, z: -17 }];
  const breach = { x: b / 2, z: -12, w: 4, d: 2 };
  const hazards = [cells[8], cells[11], cells[12], turn, { x: b, z: -8.5 }, { x: b / 2, z: -10 }, { x: b / 2, z: 0 }, branch];
  const traps = hazards.slice(3).concat(hazards.slice(0, 3)).slice(0, 4 + Math.min(tier - 1, 4)).map(({ x, z }, i) => ({
    x,
    z,
    style: (index2 + tier + i) % 4,
    phase: rand() * Math.PI * 2,
    axis: i === 1 ? "x" : i === 2 ? "fixed" : "z"
  }));
  const props2 = [
    ["barrel", a + 1.6, 1.1],
    ["keg", a - 1.5, -1.2],
    ["barrel", b + 1.5, 2.1],
    ["barrel", b - 1.5, -10.3],
    [burst === "hail" ? "ice" : "pylon", 5.3, -31],
    ["keg", -5.3, -26]
  ];
  return {
    port,
    tier,
    name,
    a,
    b,
    ambusher,
    lieutenant,
    guardian,
    burst,
    rooms,
    areas,
    links,
    gates,
    breach,
    traps,
    props: props2,
    plate,
    shrine,
    warden,
    crossing: crossing2,
    boss: boss2,
    runes,
    spring
  };
}
function trapPosition(q, t) {
  const shift = Math.sin(q.phase + t * 1.75);
  return { x: q.x + (q.axis === "x" ? shift : 0), z: q.z + (q.axis === "z" ? shift : 0) };
}
var cache = /* @__PURE__ */ new Map();
for (const [i, port] of tuning.depth.ports.entries())
  for (let tier = 1; tier <= tuning.depth.tiers; tier++) cache.set("deep-" + port + "-" + tier, makePlan(port, tier, i));
function depthPlan(zone) {
  if (typeof zone !== "string" || !zone.startsWith("deep-")) return;
  return cache.get(zone) ?? cache.get(zone.replace(/^(deep-[a-z]+-\d+)-[1-9]\d*$/, "$1"));
}
var isDepth = (zone) => !!depthPlan(zone);
var depthPort = (zone) => depthPlan(zone)?.port || zone;
var depthTier = (zone) => depthPlan(zone)?.tier || 1;
var contains = (q, x, z, gap) => Math.abs(q.x - x) <= q.w * 0.5 - gap && Math.abs(q.z - z) <= q.d * 0.5 - gap;
function depthWalkable(zone, x, z) {
  const plan2 = depthPlan(zone);
  return !!plan2 && plan2.areas.some((q) => contains(q, x, z, 0.26)) && !contains(plan2.breach, x, z, -0.26);
}
function depthFree(p, x, z) {
  const plan2 = depthPlan(p.zone);
  return !plan2 || !plan2.gates.some((q, i) => i >= (p.depth?.stage || 0) && Math.abs(q.x - x) < 3.4 && Math.abs(q.z - z) < 0.54);
}
function depthLOS(a, b) {
  if (!isDepth(a.zone)) return true;
  const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.35);
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
    if (!depthWalkable(a.zone, x, z) || !depthFree(a, x, z)) return false;
  }
  return true;
}

// src/surveys.js
var surveys = {
  petal: {
    zone: "orchid",
    x: -16,
    z: -7,
    name: "Petal Sigil",
    story: "A moth came aboard with pollen on its wings. We followed its sisters to the island that blooms at dusk."
  },
  brass: {
    zone: "gale",
    x: 17,
    z: 2,
    name: "Brass Sigil",
    story: "The Admiral stole our flowers. Now each turn of his great clock returns this city to the hour of the theft."
  },
  star: {
    zone: "lagoon",
    x: 15,
    z: -16,
    name: "Star Sigil",
    story: "We dropped the last seed into the sea. The Oracle taught it to sing. Even here, we can hear the bells of home."
  }
};
var stations2 = Object.entries(surveys).map(([id, d]) => Object.assign(d, { id, action: "survey", range: 2.6 }));
var surveyCount = (p) => stations2.filter((q) => p.sigils?.[q.id] === true).length;
function surveyPoints({ self: p }) {
  const q = stations2.find((q2) => q2.zone === p.zone);
  return q ? [{ ...q, name: (p.sigils?.[q.id] ? "Read " : "Trace ") + q.name }] : [];
}
function surveyAct(w, p, msg, ctx) {
  const q = stations2.find((q2) => q2.zone === p.zone && q2.id === msg.id);
  if (!q || msg.action !== "survey" || p.hp <= 0 || p.travel || !(Math.hypot(p.x - q.x, p.z - q.z) <= q.range + 0.2)) return "Move closer to the sigil.";
  if (p.sigils?.[q.id]) return q.story;
  p.sigils = { ...p.sigils, [q.id]: true };
  if (p.catalog) p.catalog["relic:" + q.id] = true;
  const count4 = surveyCount(p), bonus2 = count4 === stations2.length;
  p.inv.shard = (p.inv.shard || 0) + (bonus2 ? 6 : 1);
  p.xp += 15;
  ctx.emit({ type: "quest", x: q.x, z: q.z, zone: q.zone, who: p.id });
  return q.name + " \xB7 " + count4 + "/3 \xB7 +15 XP \xB7 " + (bonus2 ? "Set complete! +6 Crown shards" : "+1 Crown shard");
}

// src/landmarks.js
var sigil = (q) => ["sigil", q.x, q.z, 1.6, 1.6];
var scenery = {
  ...bellScenery,
  sea: [],
  ...Object.fromEntries(Object.values(ateliers).map((h) => [h.id, h.scenery])),
  ...Object.fromEntries(Object.entries(frontierSolids).map(([id, list]) => [id, list.map(({ x, z, w, d }) => ["quay", x, z, w, d])])),
  orchid: [
    ["bloom", -13, 8, 3.2, 3],
    ["bloom", 14, -9, 3.3, 3.2],
    ["bloom", -18, -17, 3.8, 3.8],
    ["fig", -13, -1, 3, 3],
    ["fig", 18, 7, 3.1, 3.1],
    ["fig", -11, -14, 2.6, 2.6],
    ["fig", 12, 1, 2.6, 2.6],
    ["bloom", 19, -18, 3.1, 3.1],
    ["bloom", -20, 2, 3.3, 3.2],
    sigil(surveys.petal)
  ],
  gale: [
    ...[-9, 9].flatMap((x) => [8, -3, -14].map((z) => ["compound", x, z, 5, 5])),
    sigil(surveys.brass)
  ],
  lagoon: [
    ["fan", -14, 7, 3.1, 3.1],
    ["fan", 13, -5, 3.4, 3.4],
    ["fan", -18, -15, 3, 3],
    ["bell", -13, -4, 3.8, 3.8],
    ["bell", 15, 9, 3.8, 3.8],
    ["bell", -11, -17, 3.8, 3.8],
    ["fan", 19, 2, 2.9, 2.9],
    ["fan", -20, -5, 2.9, 2.9],
    sigil(surveys.star)
  ],
  arena: [
    ...Array.from({ length: 12 }, (_, j) => {
      const t = (j + 0.5) * Math.PI / 6;
      return ["column", 16.2 * Math.sin(t), -2 + 16.2 * Math.cos(t), 1.42, 1.42];
    }),
    ["stand", -21, -3, 3.8, 19],
    ["stand", 21, -3, 3.8, 19],
    ["dais", 0, -20, 10, 3.7]
  ],
  settlement: [
    ["lodge", 0, -21.35, 10.9, 1.35],
    ["hearth", 0, -20.53, 2.2, 0.85],
    ...[-1, 1].flatMap((side) => [["stalls", side * 5, -18.45, 1.1, 6.2], ["pool", side * 4, -16.1, 1.32, 1.5]]),
    ...settlementPlots.map((p) => ["plot", p.x, p.z, 4, 4]),
    ...settlementSites.filter((q) => q.kind !== "dock").map((q) => [q.kind, q.x, q.z, 1.56, 1.56]),
    ["board", 0, 11.8, 2.43, 0.32],
    ["windmill", 19, -18, 4.7, 4.7],
    ["store", -19, -19, 4.6, 3.7]
  ],
  harbor: [
    ["fountain", 0, -2, 2.86, 2.86],
    ["solstice", 4.8, -4, 1.95, 1.95],
    ["well", -14, -2, 1.45, 1.45],
    ["mill", -19, -16, 4.35, 4.35],
    ["beacon", 20, 18, 4.44, 4.44],
    ["booth", 6.8, 4.8, 2.8, 1.65],
    ["fish-stall", -14, 17.6, 3.3, 2],
    ["bench", -5.8, 6.7, 2.1, 0.65],
    ["oak", -10, 10, 1.1, 1.1],
    ["pine", -20, -8, 1, 1],
    ["rock", 18, 14, 1.55, 1.55],
    ["apple", -11.5, 12.6, 0.86, 0.86],
    ["birch", -4.7, -5, 0.9, 0.9],
    ["evergreen", 14, 3, 0.85, 0.85],
    ["cherry", -15, -6, 0.9, 0.9],
    ["pink", -19, 14.6, 0.9, 0.9],
    ["spruce", -11, 16.3, 0.75, 0.75],
    ["gazebo", 9.7, -17, 4.15, 4.15],
    ["millrace", -21.71, -11.764, 4.94, 2.351],
    ["millrace", -14.89, -11.764, 2.436, 2.351],
    ["market", -19, 18, 2.8, 1.7],
    ["wind-tree", 16.5, -2, 0.77, 0.77]
  ],
  ember: [
    ["archer", -9, 3, 3, 3],
    ["archer", 9, -8, 3, 3],
    ["keep", 15.25, 3, 6.4, 5.6],
    ["breach", -14.5, -7, 6, 4],
    ["ruins", 16, -15, 6.5, 5],
    ["gatehouse", -16, -17, 7.2, 6],
    ["barricade", -15.5, 11.8, 7.6, 2],
    ["mortar", 17, 12, 4.8, 4.8],
    ["tower", 21, -6, 3, 3],
    ["tower", -21, 1, 3, 3],
    ["tower", 12, -20, 3, 3]
  ],
  caldera: [
    ["spire", -15, -15, 3.7, 3.7],
    ["spire", 14, 6, 3.9, 3.9],
    ["spire", -14.7, 10, 3.6, 3.6],
    ["crystals", 12, -6, 3, 3],
    ["crystals", -10.6, -2, 2.5, 2.5],
    ["crystals", -20, 3, 3.5, 3.5],
    ["altar", 17, -16.5, 6.8, 6],
    ["altar", -19, -6, 5.5, 5.5],
    ["crystals", 20, 13, 3, 3]
  ],
  frost: [
    ["lodge", -16, 8.5, 6, 4.6],
    ["christmas", 12, 10, 2.5, 2.5],
    ["fort", 16, -5, 6, 6],
    ["fort", -14, -15, 5.7, 6],
    ["ice", -11, -2, 2.6, 2.6],
    ["ice", 19, 5, 2.9, 2.9],
    ["ice", 12, -16, 3.4, 3.4],
    ["ice", -18, 1, 2.4, 2.4],
    ["igloo", 19, -17, 5, 5],
    ["sleigh", 18, 14, 3, 1.5]
  ],
  home: [["fire", 0, -3.8, 2.8, 1.52], ["bed", -4, -3, 2.08, 2.8], ["shelf", 4, -4, 2.3, 0.7], ["sofa", -4.7, 0.45, 1.5, 2.2], ["tea", 4, 1.5, 2.2, 1.6]],
  manor: [["throne", 0, -3.3, 3.2, 2.1], ["desk", -3, 0, 3, 1.1], ["library", -4, -3.9, 2.6, 0.7], ["fire", 4, -3.8, 2.7, 1.7], ["chess", 3.8, 0.8, 1.8, 1.9]],
  chalet: [["christmas", -3.6, -2.7, 2.4, 2.4], ["fire", 1, -3.9, 2.9, 1.6], ["bunk", 4.4, -2.6, 1.42, 3], ["bear", -4.2, 2.3, 2.2, 1.6], ["sofa", 4, 1.1, 1.6, 2.45]],
  library: [["atlas", 0, -2.5, 2.7, 2.7], ["library", -3.6, -4, 2.6, 0.7], ["shelf", 3.6, -4, 2.3, 0.7], ["library", -4, -1, 2.5, 0.65], ["library", -4, 1, 2.5, 0.65], ["map", 3.9, 0.6, 2.4, 2.8]],
  inn: [["bar", -2.2, -2, 5.3, 1], ["bottles", -2.2, -4.1, 5.3, 0.66], ["fire", 3.7, -3.8, 2.8, 1.52], ["supper", -3.1, 1.4, 2.6, 2.4], ["supper", 3.4, 0.9, 2.55, 2.4]],
  forge: [["furnace", -2.8, -3.6, 3.4, 2], ["anvil", -2.9, -0.6, 1.3, 1.2], ["tools", 2.8, -3.8, 3.8, 1.1], ["arms", 4.55, 0.7, 1.25, 3.3], ["ores", -4, 2, 1.9, 2.1]],
  market: [["wares", -3.1, -2.5, 3.5, 2.7], ["crystals", 3.5, -3, 2.7, 2.7], ["bar", 3.9, 0.2, 3, 1], ["potions", -4.2, 1, 2, 2.5]]
};
for (const q of stations) scenery[q.zone].push(["tideStation", q.x, q.z - 1.55, 2.4, 2.25]);
var obstacles = Object.fromEntries(Object.entries(scenery).map(([zone, objects]) => [zone, objects.map(([, x, z, w, d]) => ({ x, z, w, d }))]));

// src/navigation.js
var dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
var anglerPier = settlementSites.find((q) => q.kind === "dock");
var solids = { ...obstacles, harbor: [...obstacles.harbor, ...houses, ...districtSolids] };
var streetKey = (x, z) => Math.floor(x / 8) * 64 + Math.floor(z / 8);
var blocks = /* @__PURE__ */ new Map();
for (const o of solids.harbor) {
  const k = streetKey(o.x, o.z);
  for (const i of [-64, 0, 64]) for (const j of [-1, 0, 1]) {
    const id = k + i + j;
    if (!blocks.has(id)) blocks.set(id, []);
    blocks.get(id).push(o);
  }
}
function valid(zone, x, z) {
  if (isDepth(zone)) return depthWalkable(zone, x, z);
  if (!Number.isFinite(x + z) || !Object.hasOwn(solids, zone)) return false;
  if (zone === "sea") return isOpenSea(x, z);
  if (Object.hasOwn(bellRooms, zone)) {
    if (Math.abs(x) > 23 || z < -22 || z > 20) return false;
  } else if (Object.hasOwn(zones, zone)) {
    if (zone === "harbor" ? Math.abs(x) > capital.east || z < capital.north : Math.abs(x) > 37 || z < -22) return false;
    if (z > 20 + 1e-7) {
      const ferry = Math.abs(x) <= 1.44 && z <= 24.5;
      const village = zone === "harbor" && Math.abs(x + 6) <= 1 && z <= 23.3;
      const strand = zone === "settlement" && Math.abs(x - anglerPier.x) <= 1.47 && z <= anglerPier.z + 5;
      const pier = zone === "harbor" && wharves.some((q) => {
        const dx = Math.abs(x - q.x) + 0.32, half = wharfSize.length / 2;
        return z <= q.z + half - 0.32 && dx <= (z < q.z - half + 0.32 ? wharfSize.bridge : wharfSize.width) / 2;
      });
      if (!ferry && !village && !strand && !pier) return false;
    }
  } else if (Math.abs(x) > 5 || Math.abs(z) > 4) return false;
  const nearby2 = zone === "harbor" ? blocks.get(streetKey(x, z)) || [] : solids[zone];
  return !nearby2.some((o) => Math.abs(x - o.x) < o.w * 0.5 + 0.26 && Math.abs(z - o.z) < o.d * 0.5 + 0.26);
}
function path2(p, end, props2 = []) {
  if (p.zone === "sea") return seaPath(p, end);
  const free = (x, z) => valid(p.zone, x, z) && depthFree(p, x, z) && (p.zone !== "harbor" || !collidesDecor(p, x, z)) && !props2.some((q) => q.hp > 0 && Math.abs(q.x - x) < (q.kind === "wall" ? 1.82 : 0.98) && Math.abs(q.z - z) < 0.95);
  if (p.zone === "harbor" || Object.hasOwn(zones, p.zone) && p.zone !== "arena") return streetPath(p, end, free);
  const stride = 0.5;
  const start2 = { x: Math.round(p.x / stride) * stride, z: Math.round(p.z / stride) * stride };
  const key2 = (x, z) => (x + 30) * 256 + z;
  const list = [start2], visited = /* @__PURE__ */ new Set([key2(start2.x, start2.z)]);
  let best2 = start2, error = dist2(start2, end);
  for (let i = 0; i < list.length && i < 16e3; i++) {
    const a = list[i], d = dist2(a, end);
    if (d < error) {
      error = d;
      best2 = a;
    }
    if (d < Math.max(0.32, (end.range || 0) * 0.68)) break;
    for (const [u, v] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const x = a.x + u * stride, z = a.z + v * stride, id = key2(x, z);
      if (visited.has(id) || !free(x, z) || u && v && (!free(a.x, z) || !free(x, a.z))) continue;
      list.push({ x, z, prev: a });
      visited.add(id);
    }
  }
  const steps = [];
  for (let a = best2; a?.prev; a = a.prev) steps.push({ x: a.x, z: a.z });
  return steps.reverse();
}

// src/corsairs.js
var patrols = [
  {
    id: "amber",
    name: "Amber Narrows",
    captain: "Nix",
    x: -47,
    z: -170,
    r: 15,
    hp: 85,
    pace: 3.2,
    turn: 1,
    spoils: 12,
    dye: "sun",
    record: "No fare collected. All thirty hands needed on the tow.",
    hail: "Show me your hands. The lamp office counts fares."
  },
  {
    id: "rush",
    name: "White Rush",
    captain: "Morrow",
    x: 40,
    z: -170,
    r: 16,
    hp: 100,
    pace: 4.2,
    turn: -1,
    spoils: 16,
    dye: "ice",
    record: "Six hours signed out at Wicklight. Five barrels offloaded at the back stairs.",
    hail: "That kiln eats a wick a minute. What do you feed it?"
  },
  {
    id: "watch",
    name: "Last Watch",
    captain: "Vey",
    x: 0,
    z: -228,
    r: 23,
    hp: 150,
    pace: 4.8,
    turn: 1,
    spoils: 24,
    dye: "original",
    record: "Door 47 still lit at midnight. No street by that name on the chart.",
    hail: "Give me a name for the bell. Yours will do."
  },
  {
    id: "weft",
    name: "Needle Strait",
    captain: "Hem",
    x: -148,
    z: -73,
    r: 17,
    hp: 95,
    pace: 5.1,
    turn: -1,
    spoils: 15,
    dye: "rose",
    tactic: "weave",
    record: "Thirty coats from the empty boat. Washed, dried and issued to the crew.",
    hail: "I sewed this flag from the coats they left on the pier."
  },
  {
    id: "toll",
    name: "The Copper Toll",
    captain: "Penny",
    x: 158,
    z: -45,
    r: 17,
    hp: 100,
    pace: 3.6,
    turn: 1,
    spoils: 16,
    dye: "sun",
    tactic: "rake",
    record: "The clerk charged us for an empty boat. Then he sent for thirty bowls of soup.",
    hail: "Toll is a minute. Ask the castle where the rest went."
  },
  {
    id: "spill",
    name: "Raincut Pass",
    captain: "Skirl",
    x: -116,
    z: 82,
    r: 15,
    hp: 80,
    pace: 4.9,
    turn: 1,
    spoils: 12,
    dye: "jade",
    tactic: "rush",
    record: "Finch left a red float at the east point of Galehaven. Follow it to the flooded row.",
    hail: "Rain is free. Who put a price on the tide?"
  },
  {
    id: "mint",
    name: "The Clipped Crown",
    captain: "Mica",
    x: 104,
    z: 87,
    r: 18,
    hp: 90,
    pace: 3.9,
    turn: -1,
    spoils: 14,
    dye: "iris",
    tactic: "rake",
    record: "Paid the pilots in small change. Shards make too much noise under the windows.",
    hail: "Even a drowned king pays his crew."
  },
  {
    id: "lead",
    name: "Quicksilver Run",
    captain: "Tern",
    x: -131,
    z: -158,
    r: 20,
    hp: 120,
    pace: 5.4,
    turn: 1,
    spoils: 20,
    dye: "ice",
    tactic: "weave",
    record: "A man inside the mirror held up forty-seven fingers, ten at a time.",
    hail: "That mirror sees through wood. Show me the cargo."
  },
  {
    id: "spark",
    name: "The Cinder Line",
    captain: "Soot",
    x: 154,
    z: -186,
    r: 21,
    hp: 125,
    pace: 5,
    turn: -1,
    spoils: 21,
    dye: "lagoon",
    tactic: "rush",
    record: "Five missing barrels. Every one bore the seal of the lamp office.",
    hail: "Five hours of oil. Find me one drop on this ship."
  }
];
var { sin, cos: cos2, atan2, hypot, sqrt, min: min3, max: max3, PI: PI2 } = Math;
var distance = (a, b) => hypot(a.x - b.x, a.z - b.z);
var cooldowns = /* @__PURE__ */ new WeakMap();
function crossing(p, time) {
  if (p.zone !== "sea" || p.duel || p.fishing || p.travel || p.hp <= 0 || !p.moving) return;
  let record4 = cooldowns.get(p);
  if (!record4) {
    record4 = { until: 0, inside: null };
    cooldowns.set(p, record4);
  }
  if (record4.inside && distance(p, record4.inside) > record4.inside.r + 4) record4.inside = null;
  if (time < record4.until || record4.inside) return;
  return patrols.find((a) => distance(p, a) <= a.r && !p.catalog?.["corsair:" + a.id]);
}
function breakContact(p, patrol, time) {
  if (p.catalog?.["corsair:" + patrol.id]) cooldowns.delete(p);
  else cooldowns.set(p, { until: time + 14, inside: patrol });
}
function salvage(w, p, patrol) {
  const key2 = "corsair:" + patrol.id;
  p.catalog ??= {};
  if (p.catalog[key2]) return;
  p.catalog[key2] = true;
  p.inv.crystal = (p.inv.crystal || 0) + patrol.spoils;
  p.inv.timber = (p.inv.timber || 0) + 3;
  const hook = p.catalog["case:finch"] === true;
  const scrap = hook ? 4 : 2;
  p.inv.scrap = (p.inv.scrap || 0) + scrap;
  w.rewardCheckpoint = true;
  const count4 = patrols.filter((a) => p.catalog["corsair:" + a.id]).length;
  return "+" + patrol.spoils + " crystals \xB7 +3 timber \xB7 +" + scrap + " scrap" + (hook ? " (Pilot\u2019s Hook)" : "") + " \xB7 " + count4 + "/" + patrols.length + " patrols";
}
var cannonSpeed = 28;
var shellLife = 1.5;
function hullContact(s, q, prev, dt) {
  const c = cos2(q.yaw), d = sin(q.yaw);
  const x = s.x - prev.x, z = s.z - prev.z;
  const dx = s.vx * dt - (q.x - prev.x), dz = s.vz * dt - (q.z - prev.z);
  const u = (x * c - z * d) / 1.34, v = (x * d + z * c) / 2.34;
  const h = (dx * c - dz * d) / 1.34, k = (dx * d + dz * c) / 2.34;
  const a = h * h + k * k, b = u * h + v * k, e = u * u + v * v - 1;
  if (e <= 0) return 0;
  if (b >= 0 || a === 0) return Infinity;
  const det = b * b - a * e;
  if (det < 0) return Infinity;
  const t = (-b - sqrt(det)) / a;
  return t <= 1 ? t : Infinity;
}
function gunBearing(p, q, aim, velocity) {
  if (Number.isFinite(aim?.x) && Number.isFinite(aim?.z) && distance(aim, p) > 0.18)
    return atan2(aim.x - p.x, aim.z - p.z);
  const x = q.x - p.x, z = q.z - p.z;
  const vx = velocity?.vx || 0, vz = velocity?.vz || 0;
  const a = cannonSpeed ** 2 - vx * vx - vz * vz, b = x * vx + z * vz;
  const t = a > 0 ? min3(shellLife, (b + sqrt(b * b + a * (x * x + z * z))) / a) * 0.8 : 0;
  return atan2(x + vx * t, z + vz * t);
}
var scatter = [-0.17, 0, 0.17];
var broadside = [0];
var escapeRange = 30;
function separateKeels(m) {
  if (distance(m.a, m.b) >= 2.8) return;
  for (const p of m.pair) {
    const q = p === m.a ? m.b : m.a, from = m.track.get(p), other2 = m.track.get(q);
    const length = distance(from, other2);
    if (length < 1e-3) continue;
    const nx = (from.x - other2.x) / length, nz = (from.z - other2.z) / length;
    const inward = (p.x - from.x) * nx + (p.z - from.z) * nz;
    if (inward >= 0) continue;
    const x = p.x - inward * nx, z = p.z - inward * nz;
    if (isOpenSea(x, z)) {
      p.x = x;
      p.z = z;
    } else {
      p.x = from.x;
      p.z = from.z;
    }
  }
}
function raidHelm(m, dt, shoot2) {
  const { a: hero, b: raider, patrol } = m, u = raider.duel;
  const range3 = distance(hero, raider), bearing = atan2(hero.x - raider.x, hero.z - raider.z);
  const watch2 = patrol.id === "watch";
  if (!u.warning && patrol.id !== "amber" && u.hp <= u.maxHp * 0.6 && !m.tacked) {
    m.tacked = true;
    u.guard = watch2 ? 1.25 : 0.8;
    m.think = max3(m.think, u.guard);
  }
  const aim = u.warning;
  if (aim) {
    raider.moving = false;
    aim.left = max3(0, aim.left - dt);
    if (!aim.left) {
      shoot2(m, raider, aim.burst, aim);
      delete u.warning;
      m.salvo++;
      m.think = watch2 ? 1 : 1.38;
    }
    return;
  }
  const weave = patrol.tactic === "weave", rake = patrol.tactic === "rake", rush = patrol.tactic === "rush";
  const turn = patrol.turn * (m.tacked ? -1 : 1) * (Math.floor(m.elapsed / (weave ? 1.7 : 4)) % 2 ? -1 : 1);
  const far = rake ? 20 : rush ? 8 : 14, near = rake ? 14 : rush ? 4.5 : 7;
  const yaw = bearing + turn * (range3 > far ? 0.28 : range3 < near ? 2.58 : PI2 / 2);
  raider.moving = false;
  for (const off of [0, 0.75, -0.75, 1.57, -1.57, PI2]) {
    const a = yaw + off, x = raider.x + sin(a) * patrol.pace * dt, z = raider.z + cos2(a) * patrol.pace * dt;
    if (!isOpenSea(x, z, 0.15)) continue;
    Object.assign(raider, { x, z, yaw: a, moving: true });
    break;
  }
  u.aim = atan2(hero.x - raider.x, hero.z - raider.z);
  m.think -= dt;
  if (m.think > 0 || u.reload > 0) return;
  const burst = !u.cooldown && !rake && (rush ? range3 < 12 : watch2 ? m.salvo % 2 === 1 : m.salvo % 3 === 2);
  const delay = watch2 ? 0.8 : rush ? 1.28 : rake ? 0.86 : 1.04;
  u.warning = { x: hero.x, z: hero.z, burst, left: delay, delay };
}

// src/duels.js
var { sin: sin2, cos: cos3, hypot: hypot2, atan2: atan22, min: min4, max: max4, PI: PI3 } = Math;
var worlds = /* @__PURE__ */ new WeakMap();
var origins = /* @__PURE__ */ new WeakMap();
var distance2 = (a, b) => hypot2(b.x - a.x, b.z - a.z);
var facing = (a, b) => atan22(b.x - a.x, b.z - a.z);
var opponent = (m, p) => p === m.a ? m.b : m.a;
var alive = (p) => p && p.hp > 0 && !p.travel && p.zone !== "arena";
var available2 = (p) => alive(p) && !p.duel;
var notice = (w, p, msg) => w.events.push({ type: "notice", to: p.id, msg });
function state(w) {
  if (!worlds.has(w)) worlds.set(w, { pending: /* @__PURE__ */ new Map(), next: /* @__PURE__ */ new WeakMap(), matches: /* @__PURE__ */ new Set(), pair: /* @__PURE__ */ new Map(), token: 0, serial: 0, board: [] });
  return worlds.get(w);
}
var total = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
function rank(w, { id, name, sea, land, sinks }) {
  if (!sea && !land && !sinks) return;
  const d = state(w);
  name = String(name || "Traveler").normalize("NFKC").replace(/[^\p{L}\p{N} _'’-]/gu, "").trim().slice(0, 18);
  d.board = d.board.filter((r) => r.id !== id);
  d.board.push({ id, name, sea: total(sea), land: total(land), sinks: total(sinks) });
  d.board.sort((a, b) => b.sea - a.sea || b.land - a.land || b.sinks - a.sinks || a.id - b.id);
  d.board.length = min4(10, d.board.length);
}
function seedDuelBoard(w, rows) {
  for (const row of rows) rank(w, row);
}
function initDuels(w, p) {
  state(w);
  delete p.duel;
  const s = p.duelStats;
  p.duelStats = { sea: total(s?.sea), land: total(s?.land), sinks: total(s?.sinks), losses: total(s?.losses) };
  rank(w, { id: p.id, name: p.name, ...p.duelStats });
}
function duelPersist(p, saved2) {
  const origin = origins.get(p);
  if (origin && !p.duel?.ambush) Object.assign(saved2, origin);
  delete saved2.duel;
}
function emit(m, p, type, extra = {}) {
  for (const to of m.humans) m.w.events.push({ type, zone: m.zone, x: p.x, z: p.z, who: p.id, to: to.id, ...extra });
}
function clear(d, i) {
  if (!i) return;
  d.pending.delete(i.a);
  d.pending.delete(i.b);
}
function current(w, i) {
  return i && i.expires > w.time && sameEstate(w, i.a, i.b) && [i.a, i.b].every((p) => w.players.includes(p) && available2(p) && p.zone === i.zone);
}
function duelView(w, p, players) {
  const d = state(w), i = d.pending.get(p), m = d.pair.get(p);
  const result = { duelBoard: d.board.map(({ name, sea, land, sinks }) => ({ name, sea, land, sinks })) };
  if (current(w, i)) result.challenge = {
    token: i.token,
    incoming: p === i.b,
    opponent: opponent(i, p).name,
    naval: i.zone === "sea",
    mode: i.mode,
    expires: i.expires
  };
  for (const q of players) {
    const peer = w.players.find((r) => r.id === q.id);
    if (peer?.duel) q.busy = true;
    if (m && opponent(m, p) === peer) {
      q.duel = peer.duel;
      q.hit = peer.hit;
    }
  }
  if (m?.bot) players.push(m.b);
  if (m?.naval) result.duelShots = m.shots.map(({ id, who, x, y, z, vx, vz }) => ({ id, who, x, y, z, vx, vz }));
  return result;
}
function berth(p) {
  for (const radius of [13, 9, 6, 4.5]) for (let i = 0; i < 32; i++) {
    const yaw = p.yaw + i * PI3 / 16;
    for (let r = 0.5; r <= radius; r += 0.5) {
      const x = p.x + r * sin2(yaw), z = p.z + r * cos3(yaw);
      if (!isOpenSea(x, z)) break;
      if (r === radius) return { x, z };
    }
  }
}
function reset(m) {
  for (const [i, p] of m.pair.entries()) {
    m.stop(p);
    Object.assign(p, m.spawn[i], { hit: 0 });
    const u = p.duel;
    Object.assign(u, { state: "countdown", roundResult: "", final: false, hp: u.maxHp, remaining: 2.5, reload: 0, cooldown: 0, braceCD: 0, guard: 0 });
  }
  for (const p of m.pair) p.duel.aim = p.yaw = facing(p, opponent(m, p));
  m.shots = [];
  m.track = new Map(m.pair.map((p) => [p, { x: p.x, z: p.z, vx: 0, vz: 0 }]));
  m.salvo = 0;
  m.think = m.patrol ? 0.6 : 1.1;
  m.elapsed = 0;
  m.phase = "countdown";
  m.remaining = 2.5;
  if (!m.patrol) emit(m, m.a, "draw");
}
function battleFittings(p, q, mode, training) {
  if (training) return p.id === -1 ? { armor: 0, cannon: 0 } : fleetStats(p);
  if (mode === "quick") return { armor: 0, cannon: 0 };
  const own3 = fleetStats(p), other2 = fleetStats(q);
  return { armor: max4(own3.armor, other2.armor - 1), cannon: max4(own3.cannon, other2.cannon - 1) };
}
function begin(w, a, b, mode, stop2, patrol) {
  const naval = a.zone === "sea", bot = !b, training = bot && !patrol, d = state(w);
  if (patrol) {
    b = {
      name: patrol.captain,
      id: -2,
      zone: "sea",
      x: a.x,
      z: a.z,
      job: "Rogue_Hooded",
      mode: "farm",
      level: 1,
      hp: patrol.hp,
      maxHp: patrol.hp,
      yaw: 0,
      fleet: { hull: "raider", skin: "ember", dye: patrol.dye, armor: 1, cannon: 2 }
    };
  } else if (training) {
    if (!naval) return "Launch your boat to practice gunnery.";
    b = { name: "Captain Mallow", id: -1, zone: "sea", x: a.x, z: a.z, job: "Knight", mode: "farm", level: 1, hp: 100, maxHp: 100, yaw: 0, fleet: { skin: "kitten", dye: "iris", armor: 0, cannon: 0 } };
  }
  const second = naval && (bot || distance2(a, b) < 5 || distance2(a, b) > 30) ? berth(a) : { x: b.x, z: b.z };
  if (!second) return "Sail into clear water to line up both ships.";
  const m = {
    w,
    a,
    b,
    stop: stop2,
    bot,
    patrol,
    naval,
    pair: [a, b],
    humans: bot ? [a] : [a, b],
    zone: a.zone,
    spawn: [{ x: a.x, z: a.z }, second],
    shots: [],
    round: 1,
    sinks: /* @__PURE__ */ new Map([[a, 0], [b, 0]])
  };
  for (const p of m.pair) {
    const q = opponent(m, p), pirate = patrol && p === b;
    const fit = pirate ? { armor: 1, cannon: 2 } : naval ? battleFittings(p, q, mode, bot) : null;
    const maxHp = pirate ? patrol.hp : naval ? 100 + 10 * fit.armor : 100;
    origins.set(p, { x: p.x, z: p.z, mount: p.mount, mode: p.mode });
    p.mount = "";
    p.boosting = false;
    p.duel = {
      naval,
      mode,
      training,
      ambush: patrol?.name,
      fit,
      opponent: q.name,
      rival: q.id,
      maxHp,
      wins: 0,
      losses: 0,
      goal: mode === "series" ? 2 : 1,
      result: ""
    };
    d.pair.set(p, m);
  }
  d.matches.add(m);
  reset(m);
}
function release(m) {
  const d = state(m.w);
  if (!d.matches.delete(m)) return;
  if (m.patrol) breakContact(m.a, m.patrol, m.w.time);
  for (const p of m.pair) {
    d.pair.delete(p);
    m.stop(p);
    if (!m.patrol && p.zone === m.zone && !p.travel) Object.assign(p, origins.get(p));
    if (p.zone === "harbor" && !p.harborFight) p.mode = "farm";
    origins.delete(p);
    delete p.duel;
    p.hit = 0;
  }
}
function duelLeave(w, p) {
  const d = worlds.get(w);
  if (!d || !p) return;
  const i = d.pending.get(p);
  if (i) {
    clear(d, i);
    notice(w, opponent(i, p), "Challenge cancelled.");
  }
  const m = d.pair.get(p);
  if (!m) return;
  if (!m.bot) {
    const q = opponent(m, p);
    const result = !m.winner ? "Draw" : q === m.winner ? "Victory" : "Defeat";
    notice(w, q, m.scored ? result + " \xB7 Match complete." : "Opponent disconnected \xB7 No result.");
  }
  release(m);
}
function respond(w, p, { id, item }, stop2) {
  const d = state(w), i = d.pending.get(p);
  if (item === "cancel" && i?.a === p && i.token === id) {
    clear(d, i);
    return "Challenge cancelled.";
  }
  if (item === "yes" || item === "no") {
    if (i?.b !== p || i.token !== id || !current(w, i)) return "That invitation is no longer open.";
    clear(d, i);
    if (item === "no") {
      notice(w, i.a, p.name + " declined.");
      return "Challenge declined.";
    }
    return begin(w, i.a, p, i.mode, stop2);
  }
  if (i) return "Finish the open invitation first.";
  if (!available2(p)) return;
  if (item === "train") return begin(w, p, null, "series", stop2);
  if (item !== "quick" && item !== "series") return;
  const q = w.players.find((r) => r.id === id);
  if (!available2(q) || q === p || q.zone !== p.zone || !sameEstate(w, p, q) || d.pending.has(q)) return "Meet a free rival in your area.";
  if ((d.next.get(p) || 0) > w.time) return "Give your rivals a moment before asking again.";
  const offer2 = { a: p, b: q, token: ++d.token, zone: p.zone, mode: item, expires: w.time + 25 };
  d.pending.set(p, offer2);
  d.pending.set(q, offer2);
  d.next.set(p, w.time + 12);
  return "Challenge sent \xB7 25 seconds to accept.";
}
function damage(m, p, n) {
  const u = p.duel;
  if (u.guard > 0) {
    n = Math.ceil(n * 0.25);
    emit(m, p, "block", { yaw: p.yaw });
  }
  const amount2 = min4(n, u.hp);
  u.hp -= amount2;
  p.hit = 0.18;
  if (amount2) emit(m, p, "hit", { amount: amount2, ally: true, heavy: amount2 >= 22 });
}
function shoot(m, p, burst, msg) {
  const u = p.duel, q = opponent(m, p);
  const yaw = gunBearing(p, q, msg, m.track.get(q));
  const tier = u.fit.cannon;
  u.aim = yaw;
  u.reload = 1.2;
  if (burst) u.cooldown = 4;
  const corsair = m.patrol && p === m.b;
  const power = corsair ? (burst ? 8 : 18) + (m.patrol.id === "watch" ? 2 : 0) : burst ? 12 + tier : 25 + tier * 3;
  for (const offset of burst ? scatter : broadside) {
    m.shots.push({
      id: ++state(m.w).serial,
      who: p.id,
      x: p.x,
      y: 0.8,
      z: p.z,
      age: 0,
      vx: cannonSpeed * sin2(yaw + offset),
      vz: cannonSpeed * cos3(yaw + offset),
      power
    });
  }
  emit(m, p, "broadside", { yaw, burst });
}
function clearPath(p, q, range3) {
  const n = Math.ceil(distance2(p, q) * 4);
  if (distance2(p, q) > range3) return false;
  for (let i = 1; i < n; i++) {
    const x = p.x + (q.x - p.x) * i / n, z = p.z + (q.z - p.z) * i / n;
    if (!valid(p.zone, x, z) || !depthFree(p, x, z)) return false;
  }
  return true;
}
function slash(m, p, burst) {
  const u = p.duel, q = opponent(m, p);
  const ranged = p.job === "Ranger" || p.job === "Mage", range3 = ranged ? 6.5 : burst ? 4.1 : 3.3;
  if (!clearPath(p, q, range3)) return "Move closer with a clear line of attack.";
  u.aim = p.yaw = facing(p, q);
  u.reload = burst ? 1.05 : ranged ? 0.76 : 0.65;
  if (burst) u.cooldown = 4;
  p.attack = 0.42;
  const fx = { yaw: p.yaw, combo: burst ? 3 : 1 };
  if (ranged) Object.assign(fx, { bolt: p.job === "Ranger" ? "bolt" : "star", tx: q.x, tz: q.z, ty: 1.1 });
  emit(m, p, "attack", fx);
  if (burst) emit(m, p, "skill", { element: "storm", r: range3 });
  m.shots.push({ who: p.id, delay: burst ? 0.32 : 0.18, range: range3 + 0.35, power: burst ? 34 : ranged ? 20 : 21 });
}
function duelAct(w, p, msg, stop2) {
  const m = state(w).pair.get(p);
  if (!m) return respond(w, p, msg, stop2);
  const item = msg.action === "duel" ? msg.item : msg.action;
  if (item === "leave") {
    if (!m.bot) {
      const q = opponent(m, p);
      const result = !m.winner ? "Draw" : q === m.winner ? "Victory" : "Defeat";
      notice(w, q, m.scored ? result + " \xB7 Match complete." : "Opponent withdrew \xB7 No result.");
    }
    release(m);
    return m.patrol ? "Slipped the blockade \xB7 Safe passage for 14 s." : "Back to your voyage.";
  }
  if (m.phase !== "fight") return;
  const u = p.duel;
  if (["guard", "block", "roll", "support"].includes(item)) {
    if (u.braceCD > 0) return;
    u.guard = 0.85;
    u.braceCD = 3;
    if (!m.naval) p.block = true;
    emit(m, p, "block", { yaw: p.yaw });
    return;
  }
  const burst = ["burst", "heavy", "skill", "ultimate"].includes(item);
  if (!burst && !["fire", "attack"].includes(item) || u.reload > 0 || burst && u.cooldown > 0) return;
  return m.naval ? shoot(m, p, burst, msg) : slash(m, p, burst);
}
function flight(m, s, p, q, dt) {
  if (!m.naval) {
    s.delay -= dt;
    if (s.delay > 0) return true;
    if (clearPath(p, q, s.range)) damage(m, q, s.power);
    return false;
  }
  const contact2 = hullContact(s, q, m.track.get(q), dt);
  const end = min4(1, (shellLife - s.age) / dt, contact2);
  const steps = max4(1, Math.ceil(dt * cannonSpeed * end / 0.18));
  const x = s.x, z = s.z;
  for (let i = 1; i <= steps; i++) {
    const travel = dt * end * i / steps;
    s.x = x + s.vx * travel;
    s.z = z + s.vz * travel;
    if (!isOpenSea(s.x, s.z)) {
      emit(m, p, "splash", { x: s.x, z: s.z, impact: false });
      return false;
    }
  }
  s.age += dt * end;
  const t = s.age / shellLife;
  s.y = 0.8 * (1 - t) + 4.6 * t * (1 - t);
  const hit = contact2 <= end;
  if (!hit && s.age < shellLife - 1e-9) return true;
  if (hit) {
    damage(m, q, s.power);
    if (m.patrol && p === m.a && q.duel.hp > 0 && m.elapsed >= (m.nextBolt || 0) && ionaStance(p) !== "rest") {
      m.nextBolt = m.elapsed + 3;
      const before = q.duel.hp;
      damage(m, q, ionaKit(p).naval);
      emit(m, p, "iona", { kind: "bolt", x: q.x, y: 0, z: q.z, amount: before - q.duel.hp });
    }
  }
  emit(m, p, "splash", { x: s.x, z: s.z, impact: hit });
  return false;
}
function guide(m, dt) {
  const p = m.b, q = m.a, d = distance2(p, q), angle2 = facing(p, q);
  const course = angle2 + (d > 15 ? 0.28 : d < 6 ? 2.36 : PI3 / 2) * Math.sign(cos3(m.elapsed * 0.72));
  const x = p.x + dt * 3.1 * sin2(course), z = p.z + dt * 3.1 * cos3(course);
  p.moving = isOpenSea(x, z);
  if (p.moving) {
    p.x = x;
    p.z = z;
    p.yaw = course;
  }
  m.think -= dt;
  if (m.think <= 0 && d < 35) {
    const salvo = Math.floor(m.elapsed / 2);
    m.think = 2;
    shoot(m, p, salvo % 4 === 3, { x: q.x + 1.8 * sin2(salvo * 2.7), z: q.z + 1.8 * cos3(salvo * 2.7) });
  }
}
function phase2(m, name, remaining) {
  m.phase = name;
  m.remaining = remaining;
  for (const p of m.pair) {
    p.duel.state = name;
    p.duel.remaining = remaining;
    m.stop(p);
  }
}
function roundEnd(m) {
  const { a, b } = m;
  const diff = a.duel.hp / a.duel.maxHp - b.duel.hp / b.duel.maxHp;
  const winner = diff === 0 || m.patrol && a.duel.hp && b.duel.hp ? null : diff > 0 ? a : b;
  if (winner) {
    winner.duel.wins++;
    opponent(m, winner).duel.losses++;
  }
  for (const p of m.pair) if (m.naval && p.duel.hp === 0) {
    const q = opponent(m, p);
    m.sinks.set(q, m.sinks.get(q) + 1);
    emit(m, p, "founder");
  }
  m.shots = [];
  if (max4(a.duel.wins, b.duel.wins) >= a.duel.goal || m.round >= a.duel.goal * 2 - 1) score(m);
  if (m.patrol) {
    const loot = winner === a && salvage(m.w, a, m.patrol);
    a.duel.result = winner === a ? "Victory" : winner === b ? "Defeat" : "Draw";
    a.duel.loot = loot || "";
    delete b.duel.warning;
    phase2(m, "result", 2.6);
    return;
  }
  phase2(m, "respawn", 2.3);
  for (const p of m.pair) {
    p.duel.roundResult = !winner ? "Draw" : winner === p ? "Victory" : "Defeat";
    p.duel.final = !!m.scored;
    if (m.bot && p === m.b) continue;
    const msg = !winner ? "Draw" : winner === p ? "Round won" : "Round lost";
    notice(m.w, p, msg + " \xB7 " + p.duel.wins + " \u2013 " + p.duel.losses);
  }
}
function score(m) {
  const { a, b } = m;
  m.scored = true;
  m.winner = a.duel.wins === b.duel.wins ? null : a.duel.wins > b.duel.wins ? a : b;
  if (m.bot || !m.winner) return;
  for (const p of m.pair) {
    const stats = p.duelStats;
    if (m.winner === p) stats[m.naval ? "sea" : "land"]++;
    else stats.losses++;
    stats.sinks += m.sinks.get(p);
    rank(m.w, { id: p.id, name: p.name, ...stats });
  }
  m.w.duelCheckpoint = true;
}
function finish(m) {
  phase2(m, "result", 4);
  for (const p of m.pair) {
    p.duel.result = !m.winner ? "Draw" : m.winner === p ? "Victory" : "Defeat";
    p.duel.hp = p.duel.maxHp;
  }
  if (m.winner) emit(m, m.winner, "quest");
}
function step(m, dt) {
  const { a, b } = m;
  if (!m.humans.every((p) => alive(p) && p.zone === m.zone && m.w.players.includes(p))) return release(m);
  m.remaining = max4(0, m.remaining - dt);
  for (const p of m.pair) p.duel.remaining = m.remaining;
  if (m.phase !== "fight") {
    if (m.remaining > 1e-6) return;
    if (m.phase === "result") return release(m);
    if (m.phase === "respawn") {
      if (m.scored) return finish(m);
      m.round++;
      return reset(m);
    }
    phase2(m, "fight", m.patrol ? 45 : 90);
  }
  m.elapsed += dt;
  for (const p of m.pair) {
    const u = p.duel;
    for (const k of ["reload", "cooldown", "guard", "braceCD"]) u[k] = max4(0, u[k] - dt);
    p.attack = max4(0, p.attack - dt);
    p.hit = max4(0, p.hit - dt);
    if (!u.guard) p.block = false;
  }
  if (m.patrol) {
    if (distance2(a, b) >= escapeRange) {
      release(m);
      notice(m.w, a, "Outran the Blackwake \xB7 Safe passage for 14 s.");
      return;
    }
    raidHelm(m, dt, shoot);
  } else if (m.bot) guide(m, dt);
  if (m.naval) separateKeels(m);
  m.shots = m.shots.filter((s) => s.who === a.id ? flight(m, s, a, b, dt) : flight(m, s, b, a, dt));
  if (m.naval) for (const p of m.pair) {
    const last = m.track.get(p);
    last.vx = (p.x - last.x) / dt;
    last.vz = (p.z - last.z) / dt;
    last.x = p.x;
    last.z = p.z;
  }
  if (!a.duel.hp || !b.duel.hp || m.remaining < 1e-6) roundEnd(m);
}
function tickDuels(w, dt, stop2) {
  const d = worlds.get(w);
  if (!d) return;
  for (const i of d.pending.values()) if (!current(w, i)) clear(d, i);
  for (const m of d.matches) step(m, dt);
  if (stop2) for (const p of w.players) {
    if (d.pending.has(p)) continue;
    const patrol = crossing(p, w.time);
    if (patrol) begin(w, p, null, "raid", stop2, patrol);
  }
}

// src/appearance.js
var fields = ["job", "palette", "hero", "hair", "skin", "cat", "race", "face", "pattern", "build", "cut", "iris", "adorn", "mark", "kit", "weapon", "gem"];
function publicLook(look) {
  if (!look) return;
  const out = { cat: !!look.cat };
  for (const k of fields) {
    const v = look[k];
    if (k === "weapon" || k === "gem") {
      if (typeof v === "string") out[k] = v.slice(0, 42);
    } else if (k !== "cat" && Number.isInteger(v) && v >= 0 && v <= 32) out[k] = v;
  }
  return out;
}

// src/harbor-battle.js
var harborDuration = 20 * 60;
var raiding = (p) => p.zone === "harbor" && p.mode === "fight" && !!p.harborFight && !p.duel && !p.travel;
var watch = { ivo: "wisp", lark: "wisp", clove: "sapper", pearl: "sapper", finch: "archer" };
var warn = (w, p, msg) => w.events.push({ type: "notice", to: p.id, msg });
function enterHarborBattle(w, p, ctx, spawn2) {
  if (p.zone !== "harbor" || p.duel || p.travel) return;
  if (p.mode !== "fight") {
    delete p.harborFight;
    return;
  }
  if (!w.harborBattle) {
    const villagers = npcList(ctx);
    const start2 = w.enemies.length;
    spawn2(w, "harbor", [
      ...villagers.map((n) => [watch[n.id] || "brawler", n.x, n.z, 0, null, n.name]),
      ...houses.map((h) => ["brawler", h.x, h.z, 0, null, h.name])
    ]);
    const guard = w.enemies.slice(start2);
    for (const [i, m] of guard.entries()) {
      if (i < villagers.length) {
        const n = villagers[i];
        m.id = m.villager = n.id;
        m.yaw = n.yaw;
        m.rest = 1.2;
      } else {
        const h = houses[i - villagers.length];
        m.id = "facade-" + h.id;
        m.structure = h.id;
        m.kind = "building";
        m.hitAt = -10;
        m.radius = Math.min(h.w, h.d) * 0.5;
        m.hp = m.maxHp = h.id === "manor" || h.id === "forge" ? 160 : 112;
      }
    }
    w.harborBattle = { guard, left: harborDuration };
  }
  p.harborFight = true;
  warn(w, p, "Harbor raid \xB7 Target villagers or buildings. Explore to stand down.");
}
function harborView(w, p) {
  if (!raiding(p) || !w.harborBattle) return {};
  const { guard, left } = w.harborBattle;
  let ruins = 0, down = 0;
  for (const m of guard) if (!m.hp) {
    if (m.structure) ruins++;
    else down++;
  }
  return { harborBattle: { left: Math.ceil(left), ruins, down } };
}
function advanceHarbor(w, dt) {
  const raid = w.harborBattle;
  if (!raid || (raid.left -= dt) > 1e-6) return;
  delete w.harborBattle;
  for (const list of ["enemies", "shots", "hazards"]) w[list] = w[list].filter((m) => m.zone !== "harbor");
  for (const p of w.players) {
    if (raiding(p)) {
      Object.assign(p, { mode: "farm", target: null, order: [], attack: 0, roll: 0, block: false, vx: 0, vz: 0, alert: 0 });
      if (p.hp > 0) p.hp = p.maxHp;
      w.events.push({ type: "quest", zone: "harbor", to: p.id, x: p.x, z: p.z, who: p.id });
      warn(w, p, "The bells ring. Lumina Harbor is rebuilt and everyone forgives you!");
    }
    delete p.harborFight;
  }
}
function harborFallen(w, m, ctx) {
  if (m.structure) ctx.emit({ type: "explosion", kind: "wall", zone: "harbor", battle: true, x: m.x, z: m.z, r: 5.4 });
  for (const q of w.players) {
    if (!raiding(q)) continue;
    if (q.target === m.id) q.target = null;
    if (m.hits[q.id] == null || ctx.time - m.hits[q.id] > 12) continue;
    q.inv.crystal = Math.max(q.inv.crystal || 0, Math.min(1e9, (q.inv.crystal || 0) + (m.structure ? 4 : 2)));
    q.xp += m.structure ? 10 : 5;
    warn(w, q, m.name + (m.structure ? " collapsed \xB7 +4 crystals" : " stands down \xB7 +2 crystals"));
  }
  m.hits = {};
}

// src/guardians.js
var guardians2 = {
  rimelord: { name: "Skadi \xB7 Glacier Tusk", speed: 2.55, radius: 1.55, range: 5.6, windup: 1.42, rest: 1.33, aggro: 9, boss: true, hp: 1320, damage: 26 },
  cinderlord: { name: "Varka \xB7 Magma Claw", speed: 3.1, radius: 1.36, range: 6.4, windup: 1.26, rest: 1.41, aggro: 9, boss: true, hp: 1480, damage: 27 },
  fallslord: { name: "Nalu \xB7 Rainwing", speed: 3.8, radius: 1.08, range: 6.3, windup: 1.21, rest: 1.32, aggro: 8.7, boss: true, hp: 1210, damage: 20 },
  solarlord: { name: "Aurex \xB7 Gilded Cobra", speed: 2.98, radius: 1.34, range: 5.8, windup: 1.33, rest: 1.28, aggro: 9, boss: true, hp: 1640, damage: 29 },
  orbitlord: { name: "Vesper \xB7 Star Engine", speed: 2.68, radius: 1.39, range: 7.2, windup: 1.52, rest: 1.27, aggro: 9.5, boss: true, hp: 2020, damage: 32 }
};
var boss = (kind) => [kind, 0, -11, 0, kind];
var islandPatrols = {
  rime: [
    ["wolf", -2, 9, 0, null, "Tundra hound"],
    ["wolf", 3, 8, 0, null, "Tundra hound"],
    ["wisp", -4, 3, 0, null, "Icicle sprite"],
    ["brawler", 3, 1, 0, "Skeleton_Warrior", "Permafrost guard"],
    ["wisp", -3, -4, 0, "Skeleton_Mage", "Frost whisperer"],
    boss("rimelord")
  ],
  cinder: [
    ["sapper", -3, 9, 0, null, "Crater raider"],
    ["brawler", 2, 7, 0, null, "Basalt guard"],
    ["wolf", -2, 3, 0, "Spider", "Cinder mite"],
    ["sapper", 4, 0, 0, null, "Sulfur bomber"],
    ["brawler", -3, -4, 0, "Skeleton_Warrior", "Scorched legionary"],
    boss("cinderlord")
  ],
  falls: [
    ["wolf", 2, 9, 0, "Frog", "Rainpool hopper"],
    ["wisp", -3, 6, 0, "Wasp", "Honeyleaf wasp"],
    ["wolf", 3, 3, 0, "Snake", "Bamboo viper"],
    ["ray", -4, 0, 0, "ray", "Cascade skimmer"],
    ["wisp", 2, -4, 0, "Wasp", "Nest guardian"],
    boss("fallslord")
  ],
  solar: [
    ["wolf", -2, 8, 0, "Snake", "Temple asp"],
    ["brawler", 3, 7, 0, "Skeleton_Warrior", "Gilt legionary"],
    ["wisp", -4, 2, 0, "Skeleton_Mage", "Sun priest"],
    ["archer", 4, 0, 0, null, "Court archer"],
    ["wolf", -2, -4, 0, "Snake", "Crown fang"],
    boss("solarlord")
  ],
  orbit: [
    ["wisp", -3, 8, 0, null, "Astral mote"],
    ["ray", 3, 7, 0, "ray", "Nebula ray"],
    ["brawler", -4, 2, 0, "Skeleton_Warrior", "Eclipse knight"],
    ["wisp", 4, 0, 0, "Skeleton_Mage", "Comet reader"],
    ["wisp", -2, -4, 0, null, "Void spark"],
    boss("orbitlord")
  ]
};
var islandProps = {
  rime: [["ice", -5, 10], ["ice", 5, 5], ["ice", -4, -1], ["ice", -5, -10], ["ice", 5, -12]],
  cinder: [["barrel", 5, 10], ["keg", 5, 7], ["barrel", -5, 3], ["keg", -5, -8], ["barrel", 5, -11]],
  falls: [["pylon", -5, 9], ["barrel", 5, 4], ["pylon", -5, -4], ["pylon", 5, -12]],
  solar: [["barrel", 5, 9], ["pylon", -5, 4], ["keg", 5, -5], ["pylon", -5, -10], ["pylon", 5, -13]],
  orbit: [["pylon", 5, 10], ["pylon", -5, 6], ["pylon", 5, -3], ["pylon", -5, -9], ["pylon", 5, -11]]
};
function guardianCast(w, m, target, sequence, time, power, warn3) {
  const { sin: sin5, cos: cos6, PI: PI4 } = Math, phase3 = m.phase, turn = sequence % 3, yaw = m.yaw;
  const offset = (o, a, d) => ({ x: o.x + sin5(a) * d, z: o.z + cos6(a) * d });
  const ring2 = (kind, o, r, delay = 0, arc = 0) => warn3(w, m, kind, o.x, o.z, r, time + delay, power, arc);
  const lane = (kind, o, a, width2, length, delay = 0) => warn3(
    w,
    m,
    kind,
    o.x,
    o.z,
    length,
    time + delay,
    power,
    0,
    { shape: "lane", yaw: a, halfWidth: width2, halfLength: length }
  );
  const cone = (kind, r, a, halfAngle, delay = 0) => warn3(
    w,
    m,
    kind,
    m.x,
    m.z,
    r,
    time + delay,
    power,
    0,
    { shape: "cone", yaw: a, halfAngle }
  );
  switch (m.kind) {
    case "rimelord":
      if (turn === 0) {
        m.tell = "Glacier march \xB7 dodge sideways";
        lane("frost", target, yaw, 1.35, 6.8);
        if (phase3 > 1) for (const k of [-1, 1]) lane("frost", offset(target, yaw + PI4 / 2, k * 3.1), yaw, 1.24, 6.8, 0.58);
      } else if (turn === 1) {
        m.tell = "Tusk sweep \xB7 circle behind";
        cone("frost", 6.4, yaw, 1.34);
        if (phase3 === 3) cone("frost", 4.85, yaw + PI4, 1.01, 0.8);
      } else {
        m.tell = "Icefall \xB7 run across the trail";
        for (let i = 0; i < 2 + phase3; i++) ring2("hail", offset(target, yaw, (i - 1) * 2.38), 1.52, i * 0.17, 9);
      }
      break;
    case "cinderlord":
      if (turn === 0) {
        m.tell = "Scalding sting \xB7 leave the mark";
        ring2("artillery", target, 2.17, 0, 10);
        for (let i = 0; i < phase3 + 1; i++) ring2("fissure", offset(target, yaw + 2 * PI4 * i / (phase3 + 1), 3.85), 1.47, 0.52);
      } else if (turn === 1) {
        m.tell = "Crushing claws \xB7 get past the pincers";
        for (const k of [-1, 1]) cone("slam", 6.8, yaw + k * 0.62, 0.69, k === 1 ? 0.3 : 0);
        if (phase3 === 3) ring2("quake", m, 3.35, 0.75);
      } else {
        m.tell = "Lava split \xB7 cross the first crack";
        lane("fissure", target, yaw + 0.74, 1.22, 6.6);
        lane("fissure", target, yaw - 0.74, 1.22, 6.6, 0.5);
        if (phase3 === 3) ring2("artillery", target, 2.6, 0.97, 8);
      }
      break;
    case "fallslord":
      if (turn === 0) {
        m.tell = "Plunging beak \xB7 roll aside";
        ring2("dive", target, 2.15);
        if (phase3 > 1) for (const k of [-1, 1]) ring2("tide", offset(target, yaw + PI4 / 2, 3.5 * k), 1.68, 0.52);
      } else if (turn === 1) {
        m.tell = "Feather blades \xB7 duck behind";
        for (let i = 1 - phase3; i < phase3; i++) {
          const a = yaw + i * 0.55;
          lane("petal", offset(m, a, 4.05), a, 0.77, 4, 0.11 * (i + phase3 - 1));
        }
      } else {
        m.tell = "Cascade \xB7 step through the first wave";
        for (let i = 0; i < phase3 + 1; i++) lane("tide", offset(target, yaw, (i - 1) * 2.7), yaw + PI4 / 2, 1.11, 5.6, i * 0.34);
      }
      break;
    case "solarlord":
      if (turn === 0) {
        m.tell = "Twin fangs \xB7 sidestep the second bite";
        ring2("sun", target, 1.95, 0, 1.25);
        ring2("sun", offset(target, yaw, 2.52), 2.17, 0.47, 1.25);
        if (phase3 === 3) ring2("sun", offset(target, yaw, -2.52), 1.67, 0.89, 1.25);
      } else if (turn === 1) {
        m.tell = "Sun wheel \xB7 find a shaded wedge";
        const count4 = 2 + phase3;
        for (let i = 0; i < count4; i++) {
          const a = yaw + i * 2 * PI4 / count4;
          lane("sun", offset(m, a, 4.5), a, 0.89, 4.2);
        }
        if (phase3 === 3) ring2("sun", m, 3, 0.68);
      } else {
        m.tell = "Golden coil \xB7 close in after the flash";
        ring2("sun", m, 3.8);
        const count4 = 3 + phase3;
        for (let i = 0; i < count4; i++) ring2("sun", offset(m, yaw + 2 * PI4 * i / count4, 5.25), 1.82, 0.76, 2.4);
      }
      break;
    case "orbitlord":
      if (turn === 0) {
        m.tell = "Orbit sweep \xB7 rotate with the beam";
        for (let i = 0; i <= phase3; i++) lane("void", m, yaw + i * PI4 / 4, 0.94, 8.3, i * 0.43);
      } else if (turn === 1) {
        m.tell = "Comet shower \xB7 leave the spiral";
        ring2("vortex", target, 2.17, 0, 12);
        for (let i = 1; i <= phase3 + 2; i++) ring2("vortex", offset(target, yaw + i * 2.4, 2 + i * 0.75), 1.69, 0.19 * i, 10);
      } else {
        m.tell = "Eclipse \xB7 dodge the cross, then roll in";
        lane("void", target, yaw, 1.04, 7);
        lane("void", target, yaw + PI4 / 2, 1.04, 7);
        if (phase3 > 1) for (let i = 0; i < 4; i++) ring2("vortex", offset(target, yaw + PI4 / 4 + i * PI4 / 2, 3.3), 1.64, 0.62, 2);
      }
      break;
  }
}

// src/siege.js
var cart = { id: "cart", x: 4, z: 17, action: "siege", name: "Mara\u2019s powder cart", range: 2.4 };
var quarters = [
  ["mint", "Tide Mint", -9, 8, 6, "ore", "gold ore"],
  ["armory", "Sky Arsenal", 9, 8, 6, "bomb", "fire flask"],
  ["bell", "Salt Chapel", -9, -3, 8, "potion", "healing tonic"],
  ["forge", "Boilerworks", 9, -3, 8, "essence", "wild essence"],
  ["observatory", "Pilot House", -9, -14, 10, "pearl", "moon pearl"],
  ["tower", "Clock Vault", 9, -14, 10, "shard", "crown shard"]
].map(([id, name, x, z, hp, item, label2], i) => ({ id, name, x, z, hp, item, label: label2, i, front: x - Math.sign(x) * 3.25 }));
var range2 = (p, x, z) => Math.hypot(p.x - x, p.z - z);
var roundTime = 900;
var gun = (p) => p.inv.broadside ? "Broadside" : p.inv.deckMortar ? "Mortar" : "Sling";
var upgrades = [
  { item: "deckMortar", label: "Brass deck mortar", cost: 12, cogs: 0, desc: "Double damage to buildings. Unlimited shells." },
  { item: "broadside", label: "Thunder broadside", cost: 20, cogs: 2, desc: "Twice the mortar\u2019s power. Blast a wider circle." }
];
function initSiege(w) {
  w.siege = { left: 0, hp: quarters.map((q) => q.hp), claimed: quarters.map(() => /* @__PURE__ */ new Set()), salvos: [], struck: quarters.map(() => -10) };
}
function advanceSiege(w, seconds) {
  const c = w.siege;
  if (!w.players.length && c?.salvos.length) c.salvos.length = 0;
  if (!c?.left) return;
  if ((c.left -= seconds) <= 1e-6) {
    initSiege(w);
    if (w.players.some((p) => p.zone === "gale")) w.events.push({ type: "notice", zone: "gale", msg: "The clock strikes. Galehaven rises from the ashes!" });
  }
}
function siegeView(w, p) {
  if (p.zone !== "gale") return {};
  const { hp, left, claimed, salvos, struck } = w.siege;
  return { siege: {
    hp: [...hp],
    left: Math.ceil(left),
    struck: [...struck],
    opened: claimed.map((a) => a.has(p.id)),
    salvos: salvos.map(({ i, x, z, at: at2, power }) => ({ i, x, z, at: at2, power }))
  } };
}
function siegePoints(s) {
  const { self: p, siege: c } = s;
  if (p.zone !== "gale") return [];
  const reload = p.nodeTimers?.siege || 0;
  return [cart, ...quarters.map(({ id, i, name, front, z, hp: max7 }) => {
    const hp = c?.hp[i] ?? max7, opened = c?.opened[i];
    const label2 = hp ? reload ? "Reload " + reload.toFixed(1) + "s" : gun(p) + " \xB7 " + name + " " + hp + "/" + max7 : opened ? "Salvaged \xB7 " + name : "Loot \xB7 " + name;
    return { id, x: front, z, action: "siege", name: label2, range: hp ? 6.3 : 2.6 };
  })];
}
function siegeOptions({ self: p }) {
  return upgrades.map(({ item, label: label2, cost: cost2, cogs, desc }) => {
    const owned = !!p.inv[item], locked = cogs && !p.inv.deckMortar;
    const price = cost2 + " crystals" + (cogs ? " + " + cogs + " tide cogs" : "");
    return {
      id: cart.id,
      item,
      label: label2,
      action: "siege",
      disabled: !!(owned || locked || (p.inv.crystal || 0) < cost2 || (p.inv.tideCog || 0) < cogs),
      detail: owned ? "Owned \xB7 " + desc : locked ? "Buy the deck mortar first. Collect a cog at each ruin." : price + " \xB7 " + desc
    };
  });
}
function purchase(w, p, msg) {
  if (range2(p, cart.x, cart.z) > cart.range + 0.2) return "Visit Mara beside the pier.";
  const u = upgrades.find((a) => a.item === msg.item);
  if (!u || siegeOptions({ self: p }).find((a) => a.item === msg.item).disabled) return "Check your supplies at the cart.";
  p.inv.crystal -= u.cost;
  if (u.cogs) p.inv.tideCog -= u.cogs;
  p.inv[u.item] = 1;
  w.events.push({ type: "craft", zone: "gale", x: p.x, z: p.z, who: p.id });
  return u.label + " ready \xB7 At a gate, interact to fire.";
}
function salvage2(w, p, q) {
  const claims = w.siege.claimed[q.i];
  if (claims.has(p.id)) return "Already salvaged. Visit another gate.";
  if (range2(p, q.front, q.z) > 2.8) return "Move closer to the gilded chest.";
  if (w.time - w.siege.struck[q.i] < 1.25) return "Wait for the dust to settle.";
  claims.add(p.id);
  const give = (key2, n) => {
    const old = p.inv[key2] || 0;
    p.inv[key2] = Math.min(Math.max(1e9, old), old + n);
  };
  give("crystal", q.hp);
  give("tideCog", 1);
  give(q.item, 1);
  p.xp += q.hp;
  p.counts.galeLoot = (p.counts.galeLoot || 0) + 1;
  let bonus2 = "";
  if (!p.inv.starLens && (p.counts.galeLoot >= 12 || Math.random() < 0.08)) {
    give("starLens", 1);
    bonus2 = " \xB7 Rare! Starfall lens grants +1 siege power";
  }
  w.events.push({ type: "quest", zone: "gale", x: q.front, z: q.z, who: p.id });
  return "+" + q.hp + " crystals \xB7 tide cog \xB7 " + q.label + bonus2;
}
function siegeAct(w, p, msg) {
  if (p.zone !== "gale" || p.travel || !(p.hp > 0)) return;
  if (msg.id === cart.id) return purchase(w, p, msg);
  const q = quarters.find((a) => a.id === msg.id);
  if (!q || msg.item !== "breach") return;
  if (!w.siege.hp[q.i]) return salvage2(w, p, q);
  if (p.z > 15 || p.mode !== "fight" || p.mount) return "Cross the line on foot in combat mode.";
  if (range2(p, q.front, q.z) > 6.5) return "Approach the gate to fire.";
  if (p.roll || p.block) return "Release your guard first.";
  if (p.nodeTimers.siege > 0) return "Reloading\u2026";
  const power = (p.inv.broadside ? 4 : p.inv.deckMortar ? 2 : 1) + (p.inv.starLens ? 1 : 0);
  p.nodeTimers.siege = p.inv.broadside ? 1.15 : 1.45;
  p.yaw = Math.atan2(q.front - p.x, q.z - p.z);
  p.attack = 0.31;
  p.cd.attack = Math.max(p.cd.attack, 0.26);
  p.alert = 4;
  w.siege.salvos.push({ i: q.i, x: p.x, z: p.z, at: w.time, power, who: p.id });
  w.events.push({ type: "attack", x: p.x, z: p.z, who: p.id, zone: "gale", yaw: p.yaw });
}
function strike(w, q, power) {
  const c = w.siege;
  if (!c.hp[q.i]) return false;
  c.hp[q.i] = Math.max(0, c.hp[q.i] - power);
  c.struck[q.i] = w.time;
  if (!c.left) c.left = roundTime;
  if (!c.hp[q.i]) w.events.push({ type: "notice", zone: "gale", msg: q.name + " has fallen! Every traveler can loot the chest." });
  return true;
}
function siegeBomb(w, p, x, z) {
  if (!w.siege || p.zone !== "gale" || p.z > 15 || p.travel || p.hp <= 0) return;
  for (const q of quarters) {
    if (range2({ x, z }, q.x, q.z) <= 5 && strike(w, q, 2) && !w.siege.hp[q.i])
      w.events.push({ type: "explosion", kind: "wall", x: q.x, z: q.z, zone: "gale", r: 5 });
  }
}
var flight2 = 0.53;
function tickSiege(w, dt, ctx, siegeBlast2) {
  advanceSiege(w, dt);
  const c = w.siege;
  while (c.salvos.length && w.time - c.salvos[0].at >= flight2) {
    const shot = c.salvos.shift(), q = quarters[shot.i];
    if (!strike(w, q, shot.power)) continue;
    const p = w.players.find((a) => a.id === shot.who && a.zone === "gale" && a.hp > 0 && !a.travel && a.z <= 15);
    const x = q.x - Math.sign(q.x) * 2.28, z = q.z, r = c.hp[q.i] ? 2.7 + shot.power * 0.4 : 5;
    w.events.push({ type: "explosion", kind: "wall", x, z, r, zone: "gale" });
    if (p) siegeBlast2(w, x, z, p, ctx, r);
  }
}

// src/combat.js
var rules = tuning.combat;
var { sin: sin3, cos: cos4, min: min5, max: max5, hypot: hypot3, atan2: atan23, round } = Math;
var dist3 = (a, b) => hypot3(b.x - a.x, b.z - a.z);
var angle = (a, b) => atan23(b.x - a.x, b.z - a.z);
var clamp = (v, a, b) => max5(a, min5(v, b));
var basis = (name, boss2, speed, radius, range3, windup, rest, aggro = 8) => ({ name, speed, radius, range: range3, windup, rest, aggro, boss: boss2 });
var types = {
  brawler: basis("Brass knuckle", false, 2.5, 0.52, 1.9, 0.83, 1.12),
  archer: basis("Roofbow", false, 0, 0.5, 10.5, 1.2, 1.7, 10.5),
  sapper: basis("Ash sapper", false, 1.9, 0.55, 7.5, 1.27, 1.7),
  wolf: basis("Rimefang", false, 3.35, 0.6, 2.65, 0.74, 1.2),
  wisp: basis("Gloam wisp", false, 2.25, 0.45, 5.5, 1.1, 1.5),
  colossus: basis("Vaultheart \xB7 Iron Marshal", true, 2.42, 1.42, 3.9, 1.29, 1.35, 10),
  wyvern: basis("Cinderwing \xB7 Prismatic Gale", true, 4.5, 1.12, 5.8, 1.15, 1.12, 9),
  breaker: basis("Riftbreaker \xB7 Hollow Titan", true, 1.95, 1.5, 4.5, 1.48, 1.54, 9),
  yule: basis("Briarhart \xB7 Winter King", true, 3.05, 1.02, 5.3, 1.18, 1.3, 10),
  ray: basis("Moonveil ray", false, 3.7, 0.83, 4.35, 1.14, 1.35),
  briar: basis("Briar Matriarch", true, 2.38, 1.13, 5.1, 1.42, 1.58, 8),
  admiral: basis("The Brass Admiral", true, 2.6, 1.3, 6.15, 1.25, 1.34, 8),
  oracle: basis("The Sunken Oracle", true, 2.84, 1.45, 6.42, 1.29, 1.3, 8),
  ...guardians2
};
var bossKinds = Object.keys(types).filter((id) => types[id].boss);
var towerRange = 12;
var encounters = {
  ember: [
    ["brawler", -1, 8],
    ["brawler", 1, 7],
    ["archer", -9, 3, 3],
    ["sapper", 4, 2],
    ["brawler", -2, -3, 0, "Skeleton_Warrior", "Ash sentinel"],
    ["archer", 9, -8, 3],
    ["sapper", -5, -8],
    ["colossus", 0, -15]
  ],
  caldera: [["wisp", -4, 9, 0, "Wasp", "Glass wasp"], ["wolf", 3, 9, 0, "Spider", "Crag spider"], ["wyvern", -2, 1], ["wisp", 6, -6, 0, "Skeleton_Mage", "Shard caller"], ["breaker", 0, -15]],
  frost: [["wolf", 1, 8], ["wolf", -1.5, 7, 0, "Frog", "Snowcap hopper"], ["wisp", -5, 1], ["wolf", 4, -2, 0, "Snake", "Rime adder"], ["wisp", 3, -8], ["yule", 0, -15]],
  orchid: [
    ["wolf", 1, 9, 0, "Frog", "Orchid hopper"],
    ["wisp", -4, 3, 0, "Wasp", "Roseglass wasp"],
    ["wolf", 4, 0, 0, "Snake", "Thorncoil"],
    ["wolf", -2, -5, 0, "Spider", "Silkweaver"],
    ["briar", 0, -15, 0, "briar"]
  ],
  gale: [
    ["brawler", -1.5, 9, 0, null, "Harbor watch"],
    ["brawler", 1, 9, 0, null, "Gate sergeant"],
    ["sapper", -4, 4, 0, null, "Brass bombardier"],
    ["archer", 4, 2, 0, null, "Quayside bow"],
    ["brawler", -3, -3, 0, null, "Vault marshal"],
    ["sapper", 5, -7, 0, null, "Fusekeeper"],
    ["brawler", 0, -7, 0, null, "Admiral\u2019s guard"],
    ["admiral", 0, -15, 0, "admiral"]
  ],
  lagoon: [
    ["ray", -2, 9, 0, "ray"],
    ["wolf", 4, 6, 0, "Snake", "Reef viper"],
    ["ray", 5, 0, 0, "ray", "Abyssal ray"],
    ["wisp", -4, -2, 0, "Skeleton_Mage", "Drowned cantor"],
    ["brawler", -1, -6, 0, "Skeleton_Warrior", "Coral revenant"],
    ["oracle", 0, -15, 0, "oracle"]
  ],
  ...bellPatrols,
  ...islandPatrols
};
var props = {
  ember: [
    ["barrel", -2.5, 10],
    ["keg", -5, 8],
    ["barrel", -5, 5],
    ["wall", -4, 2],
    ["barrel", 2.5, 6],
    ["pylon", 5, 4],
    ["keg", 5, 1],
    ["barrel", 3, -2],
    ["wall", 4, -5],
    ["barrel", -3, -5],
    ["pylon", -6, -7],
    ["keg", -4, -10],
    ["barrel", -3, -13],
    ["keg", 5, -13],
    ["barrel", 4, -16]
  ],
  caldera: [["pylon", 5, 6], ["pylon", -5, 3], ["pylon", -6, -1], ["wall", 3, -6], ["pylon", -4, -11], ["pylon", 4, -15]],
  frost: [["ice", -2.5, 10], ["ice", -5, 8], ["ice", 4, 5], ["ice", 4, 2], ["ice", -4, -3], ["ice", -5, -6], ["ice", 4, -11], ["ice", -3, -14]],
  orchid: [["pylon", -5, 7], ["pylon", 4, 3], ["pylon", -4, -8], ["pylon", 4, -13]],
  gale: [
    ["barrel", -5, 9],
    ["keg", -5, 6],
    ["barrel", 5, 5],
    ["keg", 5, 1],
    ["barrel", 5, -3],
    ["keg", -5, -3],
    ["barrel", -5, -7],
    ["barrel", 5, -11],
    ["keg", 5, -14],
    ["keg", -5, -15]
  ],
  lagoon: [["ice", -5, 11], ["pylon", -3, 7], ["ice", 3, 3], ["pylon", 4, -4], ["pylon", -4, -11], ["ice", 5, -12]],
  ...islandProps
};
var toughness = { colossus: 2.16, wyvern: 3.1, breaker: 3.85, yule: 2.56, brawler: 1, archer: 1.1, wolf: 1.2, wisp: 1.27, sapper: 1.1 };
var frontier = { ...guardians2, ray: { hp: 82, damage: 13 }, briar: { hp: 560, damage: 14 }, admiral: { hp: 960, damage: 21 }, oracle: { hp: 1180, damage: 23 } };
var health = (kind) => frontier[kind]?.hp ?? round(templates[kind].hp * toughness[kind]);
var baseHP = (m) => round(health(m.kind) * bellLife(m.skin) * (m.elite ? 2 : 1) * (1 + ((m.tier || 1) - 1) * (types[m.kind].boss ? 0.085 : 0.055)));
var encountersInFlight = /* @__PURE__ */ new WeakMap();
function book(m, p) {
  const scores = encountersInFlight.get(m)?.scores;
  if (!scores) return;
  if (!scores.has(p.id)) scores.set(p.id, { damage: 0, dodges: 0, interrupts: 0, hits: 0 });
  return scores.get(p.id);
}
function record2(w, p, key2) {
  for (const m of w.enemies) {
    if (!m.boss || m.zone !== p.zone || m.hp <= 0 || dist3(p, m) > 18) continue;
    const entry = book(m, p);
    if (entry) entry[key2]++;
  }
}
function results(w, m, p) {
  const time = max5(0.1, round((w.time - encountersInFlight.get(m).start) * 10) / 10);
  const entry = book(m, p);
  return { ...entry, time, dps: round(entry.damage / time * 10) / 10 };
}
function engage(w, m) {
  if (!m.boss) return;
  if (!encountersInFlight.has(m)) encountersInFlight.set(m, { start: w.time, scores: /* @__PURE__ */ new Map() });
  if (m.party) return;
  const party = w.players.filter((p) => p.mode === "fight" && vulnerable(p) && nearby(m, p, 14));
  m.party = max5(1, party.length);
  const bindings = frontier[m.kind] ? party.reduce((n, p) => n + clamp(p.gear || 0, 0, 3), 0) / m.party : 0;
  m.hp = m.maxHp = round(baseHP(m) * (1 + 0.64 * (m.party - 1)) * (1 + 0.055 * bindings));
}
var explosives = {
  barrel: { hp: 12, r: 3.8, damage: 46 },
  keg: { hp: 16, r: 4.65, damage: 58 },
  pylon: { hp: 24, r: 4.85, damage: 62 },
  ice: { hp: 16, r: 4.1, damage: 48 },
  wall: { hp: 34, r: 2.35, damage: 34 }
};
var spell = (name, element, detail, cooldown, range3, radius, damage2, options) => ({ name, element, detail, cooldown, range: range3, radius, damage: damage2, ...options });
var mage = [
  spell("Starfall", "storm", "Blast a cluster around your target.", 4.5, 9, 4, 34, { splash: true }),
  spell("Stillstorm", "frost", "Interrupt nearby enemy attacks.", 9.5, 7, 7, 24, { interrupt: 2 }),
  spell("Skybreak", "storm", "Hit every enemy within eight metres.", 18, 8, 8, 92)
];
var knight = [
  spell("Challenge", "sun", "Draw the attention of nearby foes.", 6, 6, 6, 31, { taunt: 5 }),
  spell("Sunwall", "sun", "Shield your party from half damage.", 11, 7, 7, 0, { shield: 4 }),
  spell("Citadel", "sun", "Slam foes and shield allies for six seconds.", 18, 7, 7, 71, { shield: 6, taunt: 6 })
];
var rogue = [
  spell("Twin Cut", "void", "Cut one enemy and build a combo.", 3.5, 5, 1, 38, { single: true, build: 2 }),
  spell("Sever", "void", "Spend a combo to finish a wounded enemy.", 6.5, 5, 1, 29, { single: true, finisher: true }),
  spell("Afterimage", "void", "Deliver one devastating strike.", 18, 7, 1.5, 128, { single: true, build: 3 })
];
var ranger = [
  spell("Briar Spark", "leaf", "Shoot thorns and heal nearby allies.", 4.8, 9, 7, 32, { single: true, heal: 18 }),
  spell("Bloom", "leaf", "Restore health to nearby allies.", 10.5, 8, 8, 0, { heal: 42 }),
  spell("Springtide", "leaf", "Heal your party and strike nearby foes.", 18, 8, 8, 63, { heal: 70 })
];
var barbarian = [
  spell("Fault line", "fire", "Crush nearby enemies and shatter armour.", 4.9, 4, 4, 44, { interrupt: 0.45 }),
  spell("War cry", "storm", "Drive back enemies and interrupt them.", 8, 6, 6, elements.wave.power * 3, { interrupt: 1.4 }),
  spell("Sunhammer", "fire", "Smash the ground with an erupting shockwave.", 18, 7, 7, 88, { interrupt: 2 })
];
var shade = [
  spell("Hoarfang", "frost", "Throw a blade to slow a foe and prime it for shock.", 4.2, 7, 1, 34, { single: true }),
  spell("Moonveil", "storm", "Shock nearby enemies and ward allies for two seconds.", 9, 5, 5, 22, { shield: 2 }),
  spell("Nightfall", "storm", "Strike nearby foes. Hit a chilled target again to discharge.", 18, 7, 7, 96, { interrupt: 1 })
];
var kits = { Mage: mage, Knight: knight, Ranger: ranger, Barbarian: barbarian, Rogue: rogue, Rogue_Hooded: shade };
var abilities = (job) => Object.hasOwn(kits, job) ? kits[job] : knight;
var field = {
  rime: spell("Rimepin", "frost", "Chill one foe for 5 s to slow movement and windups.", 7, 9, 1, 16, { single: true }),
  flare: spell("Flare", "fire", "Ignite a group within 2.5 m of your target for 3 s.", 9, 8, 2.5, 15, { splash: true }),
  echo: spell("Echo", "storm", "Shock one foe. Strike a burning or chilled foe to discharge.", 6, 9, 1, 20, { single: true }),
  gale: spell("Crosswind", "storm", "Interrupt nearby foes and push ordinary patrols back.", 12, 4, 4, 10, { interrupt: 0.85, repel: 16 }),
  ward: spell("Sunveil", "sun", "Halve damage to nearby allies and yourself for 2.5 s.", 14, 5, 5, 0, { shield: 2.5 }),
  mend: spell("Tide Mend", "leaf", "Restore 20 health to yourself and nearby allies.", 16, 5, 5, 0, { heal: 20 })
};
var fieldRecovery = 1.4;
var fieldActions = Object.keys(field);
for (const ability of Object.values(field)) {
  ability.cost = 12;
  ability.detail += " \xB7 " + ability.range + " m \xB7 " + ability.cooldown + " s \xB7 " + ability.cost + " stamina";
}
var spellActions = Object.freeze(["skill", "support", "ultimate", ...fieldActions]);
var books = new Map(Object.values(kits).map((kit) => [kit, [...kit, ...Object.values(field)]]));
var spellbook = (job) => books.get(abilities(job));
var basicRange = (p) => p.job === "Ranger" ? 7 : p.job === "Mage" ? 5.7 : p.job === "Rogue_Hooded" ? 4.25 : 2.55;
var basicPower = (p) => p.job === "Barbarian" ? 21 : p.job === "Rogue" ? 19 : p.job === "Rogue_Hooded" ? 17 : p.job === "Mage" ? 16 : p.job === "Knight" ? 16 : 15;
var boosted = (p, power) => round((power + min5(7, (p.level || 1) - 1) + (p.gear || 0) * itemRules.sword.bonus) * (p.buff > 0 ? 1.25 : 1) * (p.charmTime > 0 ? 1.1 : 1) * outfitBonus(p, "damage"));
var timers = ["roll", "parry", "parryCD", "attack", "hit", "comboWindow", "shield", "invuln", "alert", "staminaDelay"];
var battle = (q) => q.zone === "harbor" ? raiding(q) : !q.duel && (Object.hasOwn(encounters, q.zone) || isDepth(q.zone)) && q.z <= 15 && !q.travel && !q.ferry && !q.room;
var vulnerable = (q) => q.hp > 0 && battle(q);
var clear2 = (a, b) => bellSight(a, b) && (!isDepth(a.zone) || (!a.depth && b.depth ? depthLOS(b, a) : depthLOS(a, b)));
var facades = Object.fromEntries(houses.map((h) => [h.id, h]));
var wallSize = { w: 2.76, d: 0.86 };
var footprint = (q) => q.structure ? facades[q.structure] : q.kind === "wall" ? wallSize : null;
function contact(p, q) {
  const shape = footprint(q);
  if (!shape) return q;
  return { x: clamp(p.x, q.x - shape.w / 2, q.x + shape.w / 2), z: clamp(p.z, q.z - shape.d / 2, q.z + shape.d / 2) };
}
function reach(p, q) {
  if (footprint(q)) return dist3(p, contact(p, q));
  return max5(0, dist3(p, q) - (q.radius || (q.fuse !== void 0 ? 0.38 : 0)));
}
var nearby = (p, q, r) => p.zone === q.zone && q.hp > 0 && reach(p, q) <= r + 1e-7 && clear2(p, q);
var buffered = /* @__PURE__ */ new WeakMap();
var emit2 = (ctx, q, type, info) => ctx.emit({ type, x: q.x, z: q.z, zone: q.zone, ...q.zone === "harbor" ? { battle: true } : {}, ...info });
var countdown = (q, k, dt) => {
  q[k] = max5(0, q[k] - dt);
};
var pools = /* @__PURE__ */ new WeakMap();
function pooled(w) {
  if (!pools.has(w)) pools.set(w, { hazards: [], shots: [] });
  return pools.get(w);
}
function initCombat(w) {
  w.enemies = [];
  w.props = [];
  w.hazards = [];
  w.shots = [];
  w.attackSerial = 0;
  w.spawnSerial = 0;
  w.storms = { ember: 6, caldera: 4, frost: 7 };
  for (const [zone, list] of Object.entries(encounters)) spawnDepth(w, zone, list, props[zone], 1);
}
function spawnDepth(w, zone, list, objects = [], tier = 1) {
  const deep = isDepth(zone);
  const affixes = rules.affixes.slice(0, clamp(tier - 1, 0, rules.affixes.length));
  for (const [i, [kind, x, z, y = 0, skin, name, elite = false]] of list.entries()) {
    const def = types[kind], hp = baseHP({ kind, skin, elite, tier });
    const id = deep ? `${zone}-${kind}-${++w.spawnSerial}` : def.boss ? kind : zone + "-" + kind + i;
    w.enemies.push({
      id,
      name: name || def.name,
      skin,
      kind,
      zone,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      yaw: 0,
      tier,
      elite,
      affixes,
      status: {},
      hp,
      maxHp: hp,
      boss: def.boss,
      radius: def.radius,
      phase: 1,
      state: "idle",
      timer: 0.35,
      death: 0,
      hit: 0,
      poise: 0,
      target: null,
      taunt: 0,
      rest: 0.4,
      stagger: 0,
      sequence: 0,
      seed: i * 2.305,
      hits: {},
      vx: 0,
      vz: 0
    });
  }
  for (const [i, [kind, x, z]] of objects.entries()) {
    const hp = explosives[kind].hp;
    w.props.push({ zone, id: zone + "-prop" + (deep ? ++w.spawnSerial : i), kind, x, z, hp, maxHp: hp, fuse: 0, respawn: 0, by: null });
  }
}
function initFighter(p) {
  buffered.delete(p);
  engagements.delete(p);
  hiddenLock.delete(p);
  huntPaused.delete(p);
  Object.assign(p, {
    target: null,
    order: [],
    combo: 0,
    charge: 0,
    vx: 0,
    vz: 0,
    rollYaw: 0,
    block: false,
    ward: null,
    stamina: rules.cap,
    cd: { attack: 0, heavy: 0, roll: 0, bomb: 0, potion: 0, ionaBolt: 0, ionaHeal: 0 }
  });
  for (const key2 of spellActions) p.cd[key2] = 0;
  for (const k of timers) p[k] = 0;
}
function blockedByProp(w, zone, x, z) {
  if (zone === "ember" && (Math.abs(x + 9) < 1.65 && Math.abs(z - 3) < 1.65 || Math.abs(x - 9) < 1.65 && Math.abs(z + 8) < 1.65)) return true;
  return w.props.some((q) => q.zone === zone && q.hp > 0 && (q.kind === "wall" ? Math.abs(q.x - x) < 1.64 && Math.abs(q.z - z) < 0.69 : hypot3(q.x - x, q.z - z) < 0.64));
}
function targets(w, p, r) {
  return w.enemies.filter((m) => nearby(p, m, r)).sort((a, b) => dist3(p, a) - dist3(p, b));
}
var huntPaused = /* @__PURE__ */ new WeakSet();
function cycle(w, p, dir, range3 = 18) {
  huntPaused.delete(p);
  const ids = targets(w, p, range3).map((m) => m.id);
  const order2 = p.target ? p.order.filter((id) => ids.includes(id)) : [];
  p.order = order2.concat(ids.filter((id) => !order2.includes(id)));
  const n = p.order.length, i = p.order.indexOf(p.target);
  p.target = n ? p.order[i < 0 ? dir === 1 ? 0 : n - 1 : (i + dir + n) % n] : null;
  return n ? void 0 : "No enemies in view.";
}
function lock(w, p, id) {
  if (p.target && p.target === id) {
    if (p.activity === "hunt") huntPaused.add(p);
    p.target = null;
    p.order = [];
    return;
  }
  const ordered = targets(w, p, 18);
  const m = ordered.find((m2) => m2.id === id);
  if (!m) return "That foe is out of sight.";
  huntPaused.delete(p);
  p.target = m.id;
  p.order = ordered.map((m2) => m2.id);
  p.yaw = angle(p, m);
  if (m.kind === "archer") return "Skyhook \xB7 Strike reaches sentries up to " + towerRange + " m.";
}
var hiddenLock = /* @__PURE__ */ new WeakMap();
function trackLock(w, p) {
  if (!p.target) {
    hiddenLock.delete(p);
    return;
  }
  const m = w.enemies.find((m2) => m2.id === p.target && m2.zone === p.zone && m2.hp > 0);
  if (m && reach(p, m) <= 20) {
    if (clear2(p, m)) {
      hiddenLock.delete(p);
      const q = contact(p, m);
      if (!p.roll && dist3(p, q) > 0.01) p.yaw = angle(p, q);
      return;
    }
    const lost = hiddenLock.get(p);
    if (lost?.id !== p.target) {
      hiddenLock.set(p, { id: p.target, until: w.time + 0.85 });
      return;
    }
    if (w.time < lost.until) return;
  }
  hiddenLock.delete(p);
  p.target = null;
}
function select(w, p, r, allowProps) {
  if (p.target) return w.enemies.find((m) => m.id === p.target && nearby(p, m, r));
  const enemy = targets(w, p, r)[0];
  if (!allowProps) return enemy;
  const facing3 = (q) => cos4(angle(p, contact(p, q)) - p.yaw) > 0.62;
  const prop = w.props.filter((q) => !q.fuse && nearby(p, q, r) && facing3(q)).sort((a, b) => dist3(p, a) - dist3(p, b))[0];
  return !enemy || prop && reach(p, prop) < reach(p, enemy) - 0.2 ? prop : enemy;
}
function heal(ctx, p, n, tag) {
  const amount2 = min5(p.maxHp - p.hp, n);
  if (amount2 <= 0) return 0;
  p.hp += amount2;
  emit2(ctx, p, "heal", { who: p.id, amount: round(amount2), ...tag ? { tag } : {} });
  return amount2;
}
function aidCredit(w, p, q) {
  if (!w.enemies || p === q || q.alert <= 0 || p.zone !== q.zone || !battle(p) || !battle(q)) return;
  for (const m of targets(w, q, 14)) {
    if (m.target === q.id || w.time - m.hits[q.id] <= 25) m.hits[p.id] = w.time;
  }
}
function push(q, from, speed) {
  const a = angle(from, q);
  q.vx = sin3(a) * speed;
  q.vz = cos4(a) * speed;
}
function moveMob(w, m, x, z) {
  if (m.y > 0 || m.structure) return;
  if (m.villager) {
    if (valid("harbor", x, m.z)) m.x = x;
    if (valid("harbor", m.x, z)) m.z = z;
    return;
  }
  if (isDepth(m.zone) || Object.hasOwn(bellPatrols, m.zone)) {
    const fits = (x2, z2) => z2 <= 14.75 && valid(m.zone, x2, z2) && depthFree(m, x2, z2) && !blockedByProp(w, m.zone, x2, z2);
    const n = max5(1, Math.ceil(hypot3(x - m.x, z - m.z) * 4));
    const dx = (x - m.x) / n, dz = (z - m.z) / n;
    for (let i = 0; i < n; i++) {
      if (fits(m.x + dx, m.z)) m.x += dx;
      if (fits(m.x, m.z + dz)) m.z += dz;
    }
    return;
  }
  const limit = m.zone === "gale" ? 5.85 : m.boss ? 7.7 : 8.5;
  x = clamp(x, -limit, limit);
  z = clamp(z, -20, 14.75);
  if (!blockedByProp(w, m.zone, x, m.z)) m.x = x;
  if (!blockedByProp(w, m.zone, m.x, z)) m.z = z;
}
function interrupt(w, m, time, p) {
  if (m.structure || m.hp <= 0 || m.state === "transition" || m.state === "enrage") return;
  if ((m.boss || m.elite) && time > 0) {
    if (m.poise > 0) return;
    if (isDepth(m.zone)) m.poise = time + 1.4 + 0.45 * m.tier;
    else if (m.party > 1 || m.boss) m.poise = time + min5(3, 1.05 + 0.2 * m.party);
  }
  if (p && time > 0 && (m.state === "windup" || m.state === "strike")) record2(w, p, "interrupts");
  m.state = "stagger";
  m.timer = time;
  m.rest = 0.55;
  for (const h of w.hazards) if (h.mob === m.id) h.cancelled = true;
}
var dodges = /* @__PURE__ */ new WeakSet();
function spend2(p, cost2) {
  p.stamina = max5(0, p.stamina - cost2);
  p.staminaDelay = rules.delay;
}
function hurt(w, p, power, source2, ctx, m) {
  if (!vulnerable(p)) return;
  if (p.invuln > 0) {
    if (m && p.roll > 0 && p.mode === "fight" && !dodges.has(p)) {
      dodges.add(p);
      record2(w, p, "dodges");
      p.charge = min5(100, p.charge + 10);
      emit2(ctx, p, "parry", { who: p.id, yaw: p.yaw, dodge: true });
    }
    return;
  }
  const defending = p.mode === "fight" && p.block && p.stamina > 0;
  if (defending && p.parry > 0 && m?.hp > 0) {
    interrupt(w, m, m.boss ? 0.8 : 1.4, p);
    p.charge = min5(100, p.charge + 25);
    p.stamina = min5(rules.cap, p.stamina + 20);
    p.staminaDelay = 0;
    p.invuln = 0.28;
    p.parry = 0;
    p.yaw = angle(p, m);
    m.hits[p.id] = ctx.time;
    emit2(ctx, p, "parry", { who: p.id, yaw: p.yaw });
    return;
  }
  if (defending) {
    spend2(p, 12);
    if (!p.stamina) p.block = false;
    emit2(ctx, p, "block", { who: p.id, yaw: p.yaw });
  }
  if (m && p.shield > 0 && p.ward != null) m.hits[p.ward] = ctx.time;
  const amount2 = min5(p.hp, max5(1, round(power * (defending ? 0.26 : 1) * (p.shield > 0 ? 0.5 : 1) * (p.job === "Knight" ? 0.8 : 1) * outfitBonus(p, "defense"))));
  p.hp -= amount2;
  record2(w, p, "hits");
  p.hit = 0.18;
  p.alert = 5;
  p.invuln = 0.27;
  if (!defending) push(p, source2, amount2 > 15 ? 8 : 4.4);
  emit2(ctx, p, "hit", { amount: round(amount2), who: p.id, ally: true, heavy: amount2 > 15 });
}
var eligible = (m, q, time) => q.zone === m.zone && !q.duel && m.hits[q.id] != null && time - m.hits[q.id] <= (m.boss ? 25 : 12) && dist3(q, m) <= 18;
var engagements = /* @__PURE__ */ new WeakMap();
function assist(w, p, ctx) {
  if (p.mode !== "fight" || !battle(p) || p.zone === "harbor" || ionaStance(p) === "rest") {
    engagements.delete(p);
    return;
  }
  const hits = engagements.get(p);
  if (!hits && !p.hit) return;
  let target;
  if (hits) {
    for (const [m, until] of hits) {
      if (ctx.time >= until || m.hp <= 0 || p.zone !== m.zone) {
        hits.delete(m);
        continue;
      }
      if (p.cd.ionaBolt || p.target && m.id !== p.target || !nearby(p, m, 9)) continue;
      if (!target || dist3(p, m) < dist3(p, target)) target = m;
    }
    if (!hits.size) engagements.delete(p);
  }
  const send = (kind, q, amount2) => emit2(ctx, q, "iona", { to: p.id, who: p.id, y: q.y || 0, kind, amount: amount2 });
  if (!p.cd.ionaHeal && (p.hit > 0 || hits?.size) && p.hp <= p.maxHp * 0.55) {
    const kit2 = ionaKit(p);
    if (p.hp <= p.maxHp * kit2.threshold) {
      p.cd.ionaHeal = kit2.healCD;
      send("heal", p, round(heal(ctx, p, kit2.heal, "Iona")));
      return;
    }
  }
  if (!target) return;
  const kit = ionaKit(p), before = target.hp;
  p.cd.ionaBolt = kit.boltCD;
  wound(w, target, p, kit.damage, ctx, null, 1, "Iona");
  send("bolt", target, before - target.hp);
}
function wound(w, m, p, power, ctx, source2, impact2 = 1, tag = "") {
  if (m.hp <= 0) return;
  engage(w, m);
  if (impact2 >= 3 && m.affixes.includes("armored")) m.status.breach = 2.5;
  const resist = impact2 === 1 && m.affixes.includes("armored") && !m.status.breach;
  if (p) m.hits[p.id] = ctx.time;
  let amount2 = min5(m.hp, round(power * (resist ? 0.7 : 1)));
  if (amount2 === m.hp && m.boss && isDepth(m.zone) && !w.players.some((q) => eligible(m, q, ctx.time))) {
    amount2 = max5(0, m.hp - 1);
    if (!amount2) return;
  }
  m.hp -= amount2;
  if (m.structure) m.hitAt = ctx.time;
  m.hit = 0.15;
  if (p && m.boss) book(m, p).damage += amount2;
  emit2(ctx, m, "hit", { amount: amount2, who: m.id, y: m.y, ally: false, heavy: impact2 >= 2, tag: resist ? "Resist" : tag });
  if (m.hp <= 0) {
    m.state = "dead";
    m.timer = m.boss ? 52 : 26;
    m.death = 0;
    for (const h of w.hazards) if (h.mob === m.id) h.cancelled = true;
    emit2(ctx, m, "death", { who: m.id, boss: m.boss, kind: m.kind, y: m.y });
    if (m.zone === "harbor") return harborFallen(w, m, ctx);
    for (const q of w.players) if (eligible(m, q, ctx.time)) {
      if (q.target === m.id) q.target = null;
      bellVictory(w, q, m);
      if (m.boss && ctx.boss) {
        ctx.boss(q, m, results(w, m, q));
        continue;
      }
      const msg = ctx.progress(q, "kill", m.kind, 1, m.tier, m.elite);
      if (msg) ctx.emit({ type: "notice", to: q.id, msg });
    }
    encountersInFlight.delete(m);
    m.hits = {};
    return;
  }
  if (p && source2 && impact2 > 0 && p.zone !== "harbor" && ionaStance(p) !== "rest") {
    if (!engagements.has(p)) engagements.set(p, /* @__PURE__ */ new Map());
    engagements.get(p).set(m, ctx.time + 4);
  }
  if (source2 && !m.structure && !m.boss && m.y === 0 && impact2 > 0) push(m, source2, impact2 * 3.4);
  if (m.boss) {
    const phase3 = m.hp <= m.maxHp * rules.phases[1] ? 3 : m.hp <= m.maxHp * rules.phases[0] ? 2 : 1;
    if (phase3 > m.phase) {
      interrupt(w, m, 0);
      m.state = phase3 === 3 ? "enrage" : "transition";
      m.phase = phase3;
      m.timer = 0.84;
      m.stagger = 0;
      emit2(ctx, m, "phase", { who: m.id, phase: phase3, name: m.name, r: 4 });
    } else if (impact2 >= 2 && (m.stagger += impact2) >= 11 + 2 * (m.party - 1)) {
      m.stagger = 0;
      interrupt(w, m, 0.72, p);
    }
  } else if (impact2 >= 2) interrupt(w, m, 0.43, p);
}
function light(q, by, damage2, delay = 0.15) {
  if (q.hp <= 0 || q.fuse > 0) return;
  if (damage2 < q.hp) {
    q.hp -= damage2;
    return;
  }
  q.hp = 1;
  q.fuse = delay;
  q.by = by;
}
function explode(w, q, ctx) {
  const { r, damage: damage2 } = explosives[q.kind];
  const p = w.players.find((p2) => p2.id === q.by && p2.zone === q.zone);
  q.hp = 0;
  q.fuse = 0;
  q.respawn = 46;
  if (p) ctx.progress(p, "explode", q.kind);
  if (p && q.zone === "gale") siegeBomb(w, p, q.x, q.z);
  emit2(ctx, q, q.kind === "ice" || q.kind === "pylon" ? "shatter" : "explosion", { r, kind: q.kind });
  for (const m of w.enemies) if (nearby(q, m, r)) wound(w, m, p, damage2, ctx, q, 3);
  for (const hero of w.players) if (nearby(q, hero, r)) hurt(w, hero, damage2 * 0.32, q, ctx);
  for (const other2 of w.props) if (other2 !== q && nearby(q, other2, r + 0.1)) light(other2, q.by, damage2, 0.14 + 0.027 * dist3(q, other2));
}
function siegeBlast(w, x, z, p, ctx, r = 4) {
  if (!p || p.zone !== "gale" || !Number.isFinite(x + z + r)) return;
  const shell = { x, z, zone: "gale" };
  for (const m of w.enemies) if (nearby(shell, m, r)) wound(w, m, p, 30, ctx, shell, 3);
}
function propsTick(w, dt, ctx) {
  for (const q of w.props) {
    if (q.hp <= 0) {
      if (isDepth(q.zone)) continue;
      countdown(q, "respawn", dt);
      if (!q.respawn && !w.players.some((p) => p.zone === q.zone && dist3(p, q) < 3) && !w.enemies.some((m) => nearby(q, m, 1.65))) q.hp = q.maxHp;
    } else if (q.fuse > 0) {
      countdown(q, "fuse", dt);
      if (!q.fuse) explode(w, q, ctx);
    }
  }
}
function warn2(w, origin, kind, x, z, r, delay, power, arc = 0, shape = {}) {
  if (w.hazards.length >= 96 || !clear2(origin, { zone: origin.zone, x, z, depth: origin.depth })) return;
  const pool = pooled(w);
  const h = pool.hazards.pop() || {};
  const friendly = kind === "bomb" || kind === "storm";
  const id = "a" + ++w.attackSerial;
  Object.assign(h, {
    id,
    zone: origin.zone,
    x,
    z,
    r,
    t: delay,
    delay,
    power,
    kind,
    cancelled: false,
    mob: !friendly && origin.kind ? origin.id : null,
    by: friendly ? origin.id : null,
    arc,
    shape: "circle",
    halfWidth: 0,
    halfLength: 0,
    yaw: 0,
    halfAngle: 0
  }, shape);
  w.hazards.push(h);
  if (arc) {
    const s = pool.shots.pop() || {};
    const y = arc > 7 ? arc : (origin.y || 0) + (origin.boss ? 2.8 : 1.3);
    Object.assign(s, { id, zone: h.zone, x: origin.x, y, z: origin.z, kind, x0: origin.x, y0: y, z0: origin.z });
    w.shots.push(s);
  }
}
function covers(h, q) {
  const dx = q.x - h.x, dz = q.z - h.z;
  if (h.shape === "lane") {
    const across = dx * cos4(h.yaw) - dz * sin3(h.yaw);
    const along = dx * sin3(h.yaw) + dz * cos4(h.yaw);
    return Math.abs(across) <= h.halfWidth && Math.abs(along) <= h.halfLength;
  }
  const d = hypot3(dx, dz);
  return d <= h.r && (h.shape !== "cone" || dx * sin3(h.yaw) + dz * cos4(h.yaw) >= cos4(h.halfAngle) * d);
}
function impact(w, h, ctx) {
  const { r, kind, power } = h;
  const m = h.mob ? w.enemies.find((m2) => m2.id === h.mob) : null;
  const p = h.by == null ? null : w.players.find((q) => q.id === h.by && q.zone === h.zone);
  if (kind === "dive" && m) moveMob(w, m, h.x, h.z);
  if (h.by != null) {
    if (p && kind === "bomb" && h.zone === "gale") siegeBomb(w, p, h.x, h.z);
    for (const enemy of w.enemies) if (nearby(h, enemy, r)) {
      wound(w, enemy, p, power, ctx, h, 3);
      if (p && kind === "bomb") afflict(enemy, p, "fire");
    }
  } else {
    for (const hero of w.players) if (h.zone === hero.zone && covers(h, hero) && clear2(h, hero)) hurt(w, hero, power, m || h, ctx, m);
  }
  if (["frost", "hail", "volley", "tide", "vortex", "petal", "bloom"].includes(kind)) emit2(ctx, h, "shatter", { r, kind });
  else if (kind === "storm") emit2(ctx, h, "skill", { who: h.by, element: "storm", r });
  else if (kind !== "arrow" && (kind !== "slam" || m?.boss)) emit2(ctx, h, "explosion", { r, kind });
  if (!["arrow", "slam", "dive", "frost", "petal", "bloom", "tide", "vortex"].includes(kind)) {
    for (const q of w.props) if (nearby(h, q, r) && covers(h, q)) light(q, h.by, max5(power, 24));
  }
}
function hazardsTick(w, dt, ctx) {
  const pool = pooled(w);
  for (let i = w.hazards.length - 1; i >= 0; i--) {
    const h = w.hazards[i];
    countdown(h, "t", dt);
    if (h.arc) {
      const j = w.shots.findIndex((s) => s.id === h.id);
      if (j >= 0) {
        const s = w.shots[j], u = 1 - h.t / h.delay;
        s.x = s.x0 + (h.x - s.x0) * u;
        s.z = s.z0 + (h.z - s.z0) * u;
        s.y = (1 - u) * s.y0 + (h.arc > 7 ? 0 : h.arc * 4 * u * (1 - u));
        if (!h.t || h.cancelled) pool.shots.push(w.shots.splice(j, 1)[0]);
      }
    }
    if (!h.t || h.cancelled) {
      if (!h.cancelled) impact(w, h, ctx);
      pool.hazards.push(w.hazards.splice(i, 1)[0]);
    }
  }
}
var resonance = /* @__PURE__ */ new WeakMap();
function duet(w, p, m, ctx) {
  const mark2 = resonance.get(m);
  if (mark2 && ctx.time < mark2.ready) return false;
  if (mark2 && mark2.by !== p && ctx.time - mark2.time <= 2.4 && w.players.includes(mark2.by) && vulnerable(mark2.by) && nearby(m, mark2.by, 12)) {
    resonance.set(m, { ready: ctx.time + 5 });
    for (const q of [p, mark2.by]) q.charge = min5(100, q.charge + 8);
    emit2(ctx, m, "skill", { who: p.id, r: 2.8, element: "storm", duet: true });
    return true;
  }
  resonance.set(m, { by: p, time: ctx.time, ready: 0 });
  return false;
}
function basic(w, p, ctx, auto = false) {
  const range3 = basicRange(p);
  let target = select(w, p, range3, !auto);
  if (!target) {
    let best2 = towerRange;
    for (const m of w.enemies) {
      if (m.kind !== "archer" || m.hp <= 0 || m.zone !== p.zone || p.target && m.id !== p.target || !clear2(p, m)) continue;
      const d = dist3(p, m);
      if (d <= best2) {
        target = m;
        best2 = d;
      }
    }
  }
  if (!target && auto) return;
  if (p.target && !target) return "Move closer or tap the target again to release it.";
  const skyhook = target?.kind === "archer";
  const point2 = target && contact(p, target);
  if (point2) p.yaw = angle(p, point2);
  p.combo = target ? p.combo % 3 + 1 : 0;
  p.comboWindow = abilities(p.job) === rogue ? 6 : 1.45;
  p.cd.attack = (p.combo === 3 ? 0.59 : 0.38) + (skyhook ? 0.15 : 0);
  p.attack = 0.3;
  p.alert = 4;
  const event3 = { who: p.id, yaw: p.yaw, combo: p.combo };
  if (target && (skyhook || range3 >= 4)) {
    event3.bolt = p.job === "Ranger" ? "bolt" : "star";
    if (skyhook) event3.skyhook = true;
    event3.tx = point2.x;
    event3.tz = point2.z;
    event3.ty = (target.y || 0) + (target.boss ? 1.61 : target.skin === "Frog" || target.skin === "Spider" ? 0.42 : 1);
  }
  emit2(ctx, p, "attack", event3);
  if (!target) return;
  const linked = target.boss && p.combo === 3 && duet(w, p, target, ctx);
  const power = boosted(p, basicPower(p) * [0, 1, 1.22, 1.67][p.combo] * (skyhook ? 0.82 : 1)) + (linked ? 24 : 0);
  if (target.fuse !== void 0) {
    light(target, p.id, power);
    return;
  }
  if (skyhook && p.combo === 3) emit2(ctx, target, "skill", { who: p.id, element: "storm", r: 1.45, y: target.y });
  const discharge = target.status.shock && (target.status.chill || target.status.burn);
  if (discharge) delete target.status.shock;
  wound(w, target, p, power + (discharge ? 18 : 0), ctx, p, p.combo === 3 || discharge ? 2 : 1, discharge ? "Discharge" : "");
  if (p.combo === 3 && range3 < 4 && !skyhook) {
    for (const other2 of targets(w, p, 2.65)) if (other2 !== target && cos4(angle(p, other2) - p.yaw) > 0.26) wound(w, other2, p, power * 0.52, ctx, p, 2);
  }
  if (p.job === "Ranger") heal(ctx, p, p.combo === 3 ? 4 : 2);
  p.charge = min5(100, p.charge + 12);
}
var burns = /* @__PURE__ */ new WeakMap();
function afflict(m, p, element) {
  if (m.hp <= 0) return;
  if (element === "fire") {
    m.status.burn = 3.1;
    burns.set(m, { by: p.id, next: burns.get(m)?.next ?? 1 });
  } else if (element === "void" || element === "leaf") m.status.bleed = 5;
  else if (element === "frost") m.status.chill = 5;
  else if (element === "storm" || element === "sun") m.status.shock = 5;
}
function tickStatus(w, m, dt, ctx) {
  if (m.status.burn) {
    const burn = burns.get(m);
    if (burn && (burn.next -= dt) <= 0) {
      burn.next += 1;
      const p = w.players.find((q) => q.id === burn.by && q.zone === m.zone);
      if (p) wound(w, m, p, 4, ctx, p, 0, "Burn");
    }
  }
  for (const key2 of Object.keys(m.status)) if ((m.status[key2] -= dt) <= 0) delete m.status[key2];
  if (!m.status.burn) burns.delete(m);
}
function breaker(w, p, ctx) {
  if (p.stamina < rules.heavy) return "Breaker needs " + rules.heavy + " stamina.";
  const target = select(w, p, max5(3.1, basicRange(p)), true);
  if (!target) return "Close the distance for a breaker.";
  const crit = p.combo >= 2 && p.comboWindow > 0;
  const bleed = target.status?.bleed > 0;
  const power = boosted(p, basicPower(p) * (crit ? 2.8 : 2.05) + (bleed ? 16 : 0));
  spend2(p, rules.heavy);
  p.yaw = angle(p, target);
  p.combo = p.comboWindow = 0;
  p.cd.heavy = 2.4;
  p.cd.attack = 0.64;
  p.attack = 0.44;
  p.alert = 4;
  emit2(ctx, p, "attack", { who: p.id, yaw: p.yaw, combo: 3, heavy: true });
  emit2(ctx, target, "skill", { who: p.id, r: 1.65, y: target.y || 0, element: "storm" });
  if (target.fuse !== void 0) {
    light(target, p.id, power);
    return;
  }
  if (bleed) delete target.status.bleed;
  const casting = target.state === "windup";
  wound(w, target, p, power, ctx, p, 3, bleed ? "Bleed" : crit ? "Critical" : "");
  if (casting && target.state === "windup") interrupt(w, target, 0.92, p);
  p.charge = min5(100, p.charge + 16);
}
function cast2(w, p, action, ctx) {
  const ability = spellbook(p.job)[spellActions.indexOf(action)];
  if (action === "ultimate" && p.charge < 100) return "Land attacks or parry to build 100 charge.";
  const { range: range3, radius, damage: damage2, element } = ability;
  const fieldCast = Object.hasOwn(field, action);
  if (fieldCast && p.stamina < ability.cost) return ability.name + " needs " + ability.cost + " stamina.";
  const target = damage2 ? select(w, p, range3, !fieldCast) : null;
  if (!target && (ability.single || ability.splash)) return "Move into range of your target.";
  if (ability.repel && !w.enemies.some((m) => nearby(p, m, radius))) return "No enemies within " + radius + " m.";
  if (target) p.yaw = angle(p, target);
  const center = ability.splash || ability.single ? target : p;
  let landed = 0, helped = false;
  if (ability.heal || ability.shield) {
    for (const q of w.players) {
      if (!nearby(p, q, radius) || !battle(q)) continue;
      if (ability.shield > q.shield) {
        q.shield = ability.shield;
        q.ward = p.id;
        helped = true;
      }
      if (ability.heal && heal(ctx, q, ability.heal) > 0) {
        aidCredit(w, p, q);
        helped = true;
      }
    }
    if (fieldCast && !helped) return ability.heal ? "Everyone nearby is at full health." : "A stronger ward is active.";
  }
  if (damage2) {
    for (const m of w.enemies) {
      if (ability.single ? m !== target : !nearby(center, m, radius)) continue;
      const extra = ability.finisher ? p.combo * 12 + (m.hp < m.maxHp * 0.35 ? 24 : 0) : 0;
      wound(w, m, p, boosted(p, damage2 + extra), ctx, p, action === "ultimate" ? 3 : 2);
      afflict(m, p, element);
      if (ability.interrupt) interrupt(w, m, ability.interrupt, p);
      if (ability.repel && m.hp > 0 && !m.boss && !m.elite && !m.structure && !m.y) push(m, p, ability.repel);
      if (ability.taunt) {
        m.target = p.id;
        m.taunt = ability.taunt;
      }
      landed++;
    }
    if (!fieldCast) {
      for (const q of w.props) if (ability.single ? q === target : nearby(center, q, radius)) light(q, p.id, damage2);
    }
  }
  if (fieldCast) {
    spend2(p, ability.cost);
    for (const key2 of fieldActions) p.cd[key2] = max5(p.cd[key2], fieldRecovery);
  } else p.charge = action === "ultimate" ? 0 : min5(100, p.charge + (landed ? 16 : 0) + (landed > 1 && p.job === "Mage" ? 10 : 0));
  if (ability.finisher) p.combo = 0;
  if (ability.build && landed) {
    p.combo = min5(3, p.combo + ability.build);
    p.comboWindow = 6;
  }
  p.attack = 0.35;
  p.alert = 4;
  p.cd[action] = ability.cooldown;
  p.cd.attack = max5(0.25, p.cd.attack);
  emit2(ctx, center, "skill", { who: p.id, y: center.y || 0, r: ability.single ? 1.35 : radius, element });
}
function combatAct(w, p, action, ctx, targetId) {
  if (p.zone === "arena" || p.duel) return;
  if (action === "unblock") {
    p.block = false;
    p.parry = 0;
    return;
  }
  if (p.hp <= 0) return;
  if (action === "potion") {
    if (p.cd.potion > 0) return "Let the potion settle.";
    if (!(p.inv.potion > 0)) return "Craft healing tonics at the workshop.";
    if (!heal(ctx, p, round(itemRules.potion.strength * outfitBonus(p, "tonic")))) return "Already at full health.";
    p.inv.potion--;
    p.cd.potion = 2;
    return;
  }
  if (p.mode !== "fight") return "Draw your weapon to fight.";
  if (!battle(p)) return "Sanctuary \xB7 Follow the road north to fight.";
  if (p.roll > 0) return;
  if (action === "lock") return lock(w, p, targetId);
  if (action === "cycle" || action === "reverse") return cycle(w, p, action === "cycle" ? 1 : -1);
  if (p.cd[action] > 0) {
    if (action === "attack" && !p.block && p.cd.attack <= 0.14)
      buffered.set(p, { until: w.time + 0.18, zone: p.zone, target: p.target });
    return;
  }
  if (spellActions.includes(action) || ["attack", "roll", "block", "heavy", "bomb"].includes(action)) buffered.delete(p);
  if (action === "block") {
    if (!p.stamina) return "Recover stamina to guard.";
    if (!p.block && !p.parryCD) {
      p.parry = rules.parry;
      p.parryCD = 0.67;
    }
    p.block = true;
    p.attack = 0;
    return;
  }
  if (action === "roll") {
    if (p.stamina < rules.dodge) return "Dodge needs " + rules.dodge + " stamina.";
    spend2(p, rules.dodge);
    dodges.delete(p);
    p.rollYaw = hypot3(p.dx || 0, p.dz || 0) > 0.05 ? atan23(p.dx || 0, p.dz || 0) : p.yaw;
    p.yaw = p.rollYaw;
    p.block = false;
    p.attack = 0;
    p.roll = 0.4;
    p.invuln = rules.iframes;
    p.cd.roll = 1.12;
    emit2(ctx, p, "roll", { who: p.id, yaw: p.rollYaw });
    return;
  }
  if (p.block) return;
  if (action === "heavy") return breaker(w, p, ctx);
  if (action === "attack") return basic(w, p, ctx);
  if (action === "bomb") {
    if (!(p.inv.bomb > 0)) return "Craft fire flasks at the workshop.";
    if (w.hazards.length >= 96) return "Wait for the volley to clear.";
    const q = select(w, p, 9, true);
    if (p.target && !q) return "Locked target is out of range.";
    if (q) p.yaw = angle(p, q);
    const x = q?.x ?? p.x + sin3(p.yaw) * 5, z = q?.z ?? p.z + cos4(p.yaw) * 5;
    if (!clear2(p, { zone: p.zone, x, z, depth: p.depth })) return "A wall blocks your throw.";
    p.inv.bomb--;
    p.cd.bomb = 2.2;
    p.attack = 0.35;
    p.cd.attack = max5(0.2, p.cd.attack);
    warn2(w, p, "bomb", x, z, elements.bomb.radius, 0.67, boosted(p, elements.bomb.power * 2), 2.2);
    return;
  }
  if (spellActions.includes(action)) return cast2(w, p, action, ctx);
}
function plan(w, m, target, ctx) {
  const def = types[m.kind], p = m.phase;
  const t = max5(0.62, def.windup * (p === 3 ? 0.79 : 1) * (m.affixes.includes("swift") ? 0.88 : 1) * (m.status.chill ? 1.18 : 1));
  const n = round((frontier[m.kind] ?? templates[m.kind]).damage * (1 + 0.13 * (p - 1)) * (m.elite ? 1.35 : 1) * (1 + 0.09 * (m.tier - 1)));
  const k = m.sequence++;
  m.yaw = angle(m, target);
  m.state = "windup";
  m.timer = t;
  m.windup = t;
  m.tell = m.elite ? "Warden\u2019s seal \xB7 interrupt or dodge" : "";
  const ring2 = (kind, q, r, arc = 0, delay = t, power = n) => warn2(w, m, kind, q.x, q.z, r, delay, power, arc);
  const lane = (kind, halfWidth, halfLength, delay = t) => warn2(
    w,
    m,
    kind,
    target.x,
    target.z,
    halfLength,
    delay,
    n,
    0,
    { shape: "lane", yaw: m.yaw, halfWidth, halfLength }
  );
  const fan = (kind, q, count4, spread, r, arc) => {
    for (let i = 0; i < count4; i++) {
      const offset = (i - (count4 - 1) / 2) * spread;
      ring2(kind, { x: q.x + cos4(m.yaw) * offset, z: q.z - sin3(m.yaw) * offset }, r, arc, t + 0.08 * i, n);
    }
  };
  if (m.elite && bellStrike(m, target, k, { ring: ring2, lane, fan, t })) {
    emit2(ctx, m, "danger", { kind: m.kind, r: def.range });
    return;
  }
  if (Object.hasOwn(guardians2, m.kind)) guardianCast(w, m, target, k, t, n, warn2);
  else switch (m.kind) {
    case "brawler":
      ring2("slam", target, 1.52);
      break;
    case "archer":
      ring2("arrow", target, 1.25, 1.6);
      break;
    case "sapper":
      ring2("powder", target, 2.28, 2.6);
      break;
    case "wolf":
      ring2("dive", target, 1.52);
      break;
    case "wisp":
      ring2("frost", target, 1.92, 1.5);
      break;
    case "ray":
      if (k % 2) ring2("dive", target, 1.75);
      else ring2("tide", target, 1.82, 1.5);
      break;
    case "briar":
      if (k % 2 === 0) {
        m.tell = "Petal fan \xB7 step back";
        fan("petal", target, 2 * p - 1, 2.6, 1.52, 2.45);
      } else {
        m.tell = "Bloom \xB7 move out";
        ring2("bloom", m, 3.42);
        if (p > 1) for (let i = 0; i < p + 1; i++) {
          const a = m.yaw + Math.PI * (2 * i + 1) / (p + 1);
          ring2("petal", { x: m.x + sin3(a) * 4.8, z: m.z + cos4(a) * 4.8 }, 1.32, 1.45, t + 0.48);
        }
      }
      break;
    case "admiral":
      if (k % 3 === 0) {
        m.tell = "Broadside \xB7 leave the line";
        fan("cannon", target, p === 1 ? 3 : 5, 2.6, 1.74, 10.4);
      } else if (k % 3 === 1) {
        m.tell = "Iron bell \xB7 back away";
        ring2("slam", m, 3.72);
        if (p === 3) ring2("cannon", target, 2, 9.6, t + 0.55);
      } else {
        m.tell = "Raking fire \xB7 sidestep";
        for (let i = 0; i <= p; i++) {
          const d = 2.45 * i;
          ring2("cannon", { x: target.x + sin3(m.yaw) * d, z: target.z + cos4(m.yaw) * d }, 1.81, 9.8, t + i * 0.27);
        }
      }
      break;
    case "oracle":
      if (k % 2 === 0) {
        m.tell = "Vortex \xB7 spread out";
        const peers = w.players.filter((q) => q !== target && vulnerable(q) && nearby(m, q, 10)).sort((a, b) => dist3(target, b) - dist3(target, a));
        for (const q of [target, ...peers.slice(0, p - 1)]) ring2("vortex", q, 2.48, 2.2);
        if (p === 3) ring2("tide", m, 3.34, 0, t + 0.59);
      } else {
        m.tell = "Tidal pulse \xB7 out then in";
        ring2("tide", m, 3.94);
        const count4 = 2 + p * 2;
        for (let i = 0; i < count4; i++) {
          const a = m.yaw + Math.PI * (2 * i + 1) / count4;
          ring2("tide", { x: m.x + sin3(a) * 5.2, z: m.z + cos4(a) * 5.2 }, 1.64, 0, t + 0.68);
        }
      }
      break;
    case "colossus":
      m.tell = k % 2 === 0 ? "Vault slam \xB7 flank the marshal" : "Barrage \xB7 leave the line";
      if (k % 2 === 0) warn2(w, m, "slam", m.x, m.z, 5.4, t, n, 0, { shape: "cone", yaw: m.yaw, halfAngle: 1 + p * 0.12 });
      else fan("artillery", target, 2 * p - 1, 2.7, 1.9, 12);
      break;
    case "wyvern":
      m.tell = k % 2 === 0 ? "Dive \xB7 sidestep" : "Volley \xB7 step back";
      if (k % 2 === 0) {
        ring2("dive", target, 2 + p * 0.28);
        if (p >= 2) lane("volley", 1.4, 5, t + 0.47);
      } else fan("volley", target, p === 1 ? 1 : 3, 2.45, 1.64, 1.65);
      break;
    case "breaker":
      m.tell = p > 1 ? "Rupture \xB7 find a gap" : "Quake \xB7 move out";
      ring2("quake", m, 4.8);
      if (p > 1) {
        for (let i = 0; i < p * 2; i++) {
          const a = m.yaw + i * Math.PI / p;
          ring2("fissure", { x: m.x + sin3(a) * 5.25, z: m.z + cos4(a) * 5.25 }, 1.78, 0, t + 0.42);
        }
      }
      break;
    case "yule":
      m.tell = k % 2 === 0 ? "Rime \xB7 sidestep" : "Hail \xB7 leave the line";
      if (k % 2 === 0) lane("frost", 1.64, 5.5);
      else fan("hail", target, 3, 2.2, 1.48, 9.8);
      if (p === 3) ring2("frost", m, 3.25, 0, t + 0.66, n + elements.frost.power);
      break;
  }
  if (m.affixes.includes("volatile")) ring2("volatile", target, 2.2, 0, t + 0.76, round(n * 0.8));
  if (m.elite) ring2("fissure", m, 2.9, 0, t + 0.32);
  if (m.boss || m.elite) emit2(ctx, m, "danger", { kind: m.kind, r: def.range });
}
function seek(w, m, to, speed, dt) {
  const d = dist3(m, to);
  if (d < 0.1 || !speed) return;
  const s = min5(speed * dt, d);
  m.yaw = angle(m, to);
  const x = m.x + sin3(m.yaw) * s, z = m.z + cos4(m.yaw) * s;
  if (!blockedByProp(w, m.zone, x, z)) moveMob(w, m, x, z);
  else {
    const side = m.x > 0 ? 1 : -1;
    moveMob(w, m, m.x + side * cos4(m.yaw) * s, m.z - side * sin3(m.yaw) * s);
  }
}
var mend = /* @__PURE__ */ new WeakMap();
var pursuit = /* @__PURE__ */ new WeakMap();
function answerFire(w, m, target, dt, ctx) {
  if (m.villager || !target || !(ctx.time - m.hits[target.id] < 4)) {
    pursuit.delete(m);
    return false;
  }
  let state2 = pursuit.get(m);
  if (state2?.id !== target.id) {
    state2 = { id: target.id, wait: 1.45 };
    pursuit.set(m, state2);
  }
  state2.wait -= dt;
  if (state2.wait > 0 || m.rest > 0 || w.hazards.length >= 96) return false;
  const delay = m.status.chill ? 1.45 : 1.15;
  const power = round((frontier[m.kind] ?? templates[m.kind]).damage * 0.75);
  const r = m.boss || m.elite ? 1.95 : 1.45;
  warn2(w, m, "arrow", target.x, target.z, r, delay, power, 2);
  m.state = "windup";
  m.windup = m.timer = delay;
  m.tell = "Return fire \xB7 sidestep";
  state2.wait = 5;
  emit2(ctx, m, "danger", { kind: m.kind, r });
  return true;
}
function resetMob(m) {
  pursuit.delete(m);
  resonance.delete(m);
  m.poise = 0;
  encountersInFlight.delete(m);
  burns.delete(m);
  mend.delete(m);
  Object.assign(m, {
    party: 0,
    status: {},
    hp: baseHP(m),
    maxHp: baseHP(m),
    x: m.homeX,
    z: m.homeZ,
    yaw: 0,
    phase: 1,
    state: "idle",
    timer: 0.5,
    death: 0,
    hit: 0,
    target: null,
    taunt: 0,
    rest: 0.5,
    stagger: 0,
    sequence: 0,
    hits: {},
    vx: 0,
    vz: 0
  });
}
function actor(w, m, dt, ctx) {
  countdown(m, "timer", dt);
  if (m.hp > 0) tickStatus(w, m, dt, ctx);
  if (m.structure) {
    countdown(m, "hit", dt);
    return;
  }
  if (m.hp <= 0) {
    m.death += dt;
    if (!m.villager && !m.timer && !isDepth(m.zone) && !w.players.some((p) => p.zone === m.zone && hypot3(m.homeX - p.x, m.homeZ - p.z) < 4)) resetMob(m);
    return;
  }
  if (m.hp < m.maxHp && m.affixes.includes("regenerating") && !m.status.burn && !m.status.bleed && ctx.time - max5(...Object.values(m.hits)) >= 4) {
    const credit = (mend.get(m) || 0) + dt * m.maxHp * 0.013;
    m.hp = min5(m.maxHp, m.hp + Math.floor(credit));
    mend.set(m, credit % 1);
  }
  countdown(m, "taunt", dt);
  countdown(m, "rest", dt);
  countdown(m, "hit", dt);
  countdown(m, "poise", dt);
  if (hypot3(m.vx, m.vz) > 0.04) {
    moveMob(w, m, m.x + m.vx * dt, m.z + m.vz * dt);
    m.vx *= Math.exp(-10 * dt);
    m.vz *= Math.exp(-10 * dt);
  }
  const def = types[m.kind];
  if (m.state === "windup") {
    if (m.timer) return;
    m.state = "strike";
    m.timer = 0.28;
    m.rest = def.rest * (m.phase === 3 ? 0.64 : 1);
    return;
  }
  if (m.timer && ["strike", "stagger", "transition", "enrage"].includes(m.state)) return;
  let target, best2 = Infinity;
  for (const p of w.players) {
    if (p.zone !== m.zone || !vulnerable(p)) continue;
    const d2 = dist3(m, p);
    if (d2 > def.aggro + (m.hits[p.id] != null ? 4 : 0) || !clear2(m, p)) continue;
    if (hypot3(p.x - m.homeX, p.z - m.homeZ) > 14 && (m.villager || !(ctx.time - m.hits[p.id] < 4))) continue;
    if (m.taunt > 0 && p.id === m.target) {
      target = p;
      break;
    }
    if (d2 < best2) {
      target = p;
      best2 = d2;
    }
  }
  if (!target) {
    pursuit.delete(m);
    if (m.hp === m.maxHp && m.party) {
      m.party = 0;
      m.hp = m.maxHp = baseHP(m);
      encountersInFlight.delete(m);
    }
    m.target = null;
    if (!m.villager && m.hp < m.maxHp && ctx.time - max5(-Infinity, ...Object.values(m.hits)) > 30) resetMob(m);
    const a = ctx.time * 0.54 + m.seed;
    const dest = { x: m.homeX + sin3(a) * 1.6, z: m.homeZ + cos4(a) * 0.93 };
    const still = m.boss || !def.speed || sin3(a * 0.61) > 0.81;
    if (still) {
      dest.x = m.homeX;
      dest.z = m.homeZ;
    }
    m.state = still && dist3(m, dest) < 0.25 ? "idle" : "patrol";
    if (m.state === "patrol") seek(w, m, dest, 1.15, dt);
    return;
  }
  engage(w, m);
  m.target = target.id;
  m.yaw = angle(m, target);
  const d = dist3(m, target);
  if (answerFire(w, m, d > def.range ? target : null, dt, ctx)) return;
  if (d <= def.range && !m.rest) {
    plan(w, m, target, ctx);
    return;
  }
  const speed = def.speed * (m.phase === 3 ? 1.44 : 1) * (m.affixes.includes("swift") ? 1.22 : 1) * (m.status.chill ? 0.64 : 1);
  if (hypot3(target.x - m.homeX, target.z - m.homeZ) > 14 && hypot3(m.x - m.homeX, m.z - m.homeZ) >= 13.8) {
    m.state = "idle";
    return;
  }
  if (d > def.range * 0.76 && speed) {
    m.state = "chase";
    seek(w, m, target, speed, dt);
  } else {
    m.state = m.rest ? "recovery" : "idle";
    if (m.boss && m.phase > 1 && m.rest) {
      const step2 = (m.sequence % 2 ? -1 : 1) * speed * dt * (m.phase === 3 ? 0.84 : 0.53);
      moveMob(w, m, m.x + cos4(m.yaw) * step2, m.z - sin3(m.yaw) * step2);
    }
  }
}
function weather(w, dt, ctx) {
  for (const zone of Object.keys(w.storms)) {
    const group2 = w.players.filter((p) => p.zone === zone && vulnerable(p));
    if (!group2.length) continue;
    countdown(w.storms, zone, dt);
    if (w.storms[zone]) continue;
    const target = group2[Math.floor(ctx.time / 5) % group2.length];
    const kind = zone === "ember" ? "artillery" : zone === "caldera" ? "fissure" : "hail";
    const r = kind === "fissure" ? 2.65 : 2.2;
    const sky = { zone, x: target.x - 3, z: target.z - 5 };
    warn2(w, sky, kind, target.x, target.z, r, 1.54, elements.wave.power * 2, kind === "fissure" ? 0 : 14);
    emit2(ctx, target, "danger", { kind, r });
    w.storms[zone] = kind === "fissure" ? 5.8 : 7.45;
  }
}
function tickCombat(w, dt, ctx) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  dt = min5(dt, 0.05);
  for (const p of w.players) {
    if (p.hp <= 0 || p.zone === "arena" || p.duel) {
      engagements.delete(p);
      continue;
    }
    if (!p.cd) initFighter(p);
    for (const k of timers) countdown(p, k, dt);
    for (const k in p.cd) countdown(p.cd, k, dt);
    if (!p.staminaDelay && !p.block) p.stamina = min5(rules.cap, p.stamina + dt * rules.regen * (p.museumRank >= 1 ? 1.05 : 1));
    if (!p.comboWindow) p.combo = 0;
    if (!battle(p) || p.mode !== "fight") {
      p.block = false;
      p.target = null;
      p.roll = p.attack = p.parry = 0;
    }
    if (p.activity !== "hunt" || p.mode !== "fight") huntPaused.delete(p);
    else if (!p.target && !p.roll && !huntPaused.has(p) && p.zone !== "harbor" && battle(p)) cycle(w, p, 1, 12);
    trackLock(w, p);
    if (p.roll > 0) ctx.move(p, sin3(p.rollYaw) * dt * 10.5, cos4(p.rollYaw) * dt * 10.5);
    if (hypot3(p.vx, p.vz) > 0.04) {
      ctx.move(p, p.vx * dt, p.vz * dt);
      p.vx *= Math.exp(-9 * dt);
      p.vz *= Math.exp(-9 * dt);
    }
    const queued = buffered.get(p);
    if (queued && (w.time > queued.until || p.zone !== queued.zone || p.target !== queued.target || p.mode !== "fight" || !battle(p) || p.block || p.roll)) buffered.delete(p);
    if (!p.block && !p.roll && !p.cd.attack && p.mode === "fight" && battle(p)) {
      if (buffered.delete(p)) basic(w, p, ctx);
      else if (p.auto) basic(w, p, ctx, true);
    }
    assist(w, p, ctx);
  }
  const occupied = new Set(w.players.map((p) => p.zone));
  for (const m of w.enemies) {
    if (!occupied.has(m.zone) && m.state === "idle" && m.hp === m.maxHp && !m.party && (Object.hasOwn(islandPatrols, m.zone) || Object.hasOwn(bellPatrols, m.zone))) continue;
    actor(w, m, dt, ctx);
  }
  weather(w, dt, ctx);
  hazardsTick(w, dt, ctx);
  propsTick(w, dt, ctx);
}

// src/save.js
var record3 = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var natural = (v) => Number.isSafeInteger(v) && v >= 0;
var requireSave = (ok) => {
  if (!ok) throw Error("Unreadable traveler. The original save has been retained.");
};
function migrateSave(raw) {
  const p = typeof raw === "string" ? JSON.parse(raw) : structuredClone(raw);
  if (record3(p) && ![void 0, 1, 2].includes(p.saveVersion))
    throw new RangeError("Newer save version. Use the latest build to resume.");
  requireSave(record3(p));
  for (const key2 of ["inv", "counts", "bosses", "skills", "claims", "bonds", "nodeTimers", "answers", "lines"]) {
    if (p[key2] !== void 0) requireSave(record3(p[key2]));
  }
  if (p.inv) requireSave(Object.values(p.inv).every(natural));
  for (const key2 of ["level", "gear", "xp", "savedAt", "pityCounter", "chestSerial"]) {
    if (p[key2] !== void 0) requireSave(natural(p[key2]));
  }
  requireSave(p.level !== 0);
  if (p.hp !== void 0) requireSave(Number.isFinite(p.hp));
  for (const k of ["x", "z", "yaw"]) if (!Number.isFinite(p[k])) delete p[k];
  if (p.plots !== void 0) {
    requireSave(Array.isArray(p.plots) && p.plots.length === 12 && p.plots.every((b) => record3(b) && typeof b.crop === "string" && (!b.crop || Number.isFinite(b.age) && b.age >= 0 && Number.isFinite(b.duration) && b.duration > 0)));
  }
  for (const key2 of ["catalog", "mastery", "donated"]) {
    p[key2] ??= {};
    requireSave(record3(p[key2]));
  }
  p.parcels ??= [];
  p.furniture ??= [];
  requireSave(Array.isArray(p.furniture) && p.furniture.every((q) => record3(q) && Number.isFinite(q.x + q.z + q.angle)));
  requireSave(Array.isArray(p.parcels) && p.parcels.every((c) => record3(c) && Object.hasOwn(prizes, c.kind) && natural(c.tier) && c.tier >= 1 && c.tier <= 5 && typeof c.id === "string" && record3(c.stats) && !c.opened));
  requireSave(new Set(p.parcels.map((c) => c.id)).size === p.parcels.length);
  p.saveVersion = 2;
  p.pityCounter ??= 0;
  p.chestSerial ??= 0;
  p.savedAt ??= 0;
  for (const [key2, n] of Object.entries(p.counts || {})) {
    if (n > 0 && key2.startsWith("kill:") && key2 !== "kill:*") p.catalog["enemy:" + key2.slice(5)] = true;
  }
  for (const k of ["roseheart", "fuse", "deepEye", "ironSeal", "feather", "crownstone", "gift"]) {
    if (p.inv?.[k]) p.catalog["relic:" + k] = true;
  }
  return p;
}

// src/depths.js
var distance3 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
var threshold = tuning.depth.gate;
var point = (id, q, name, range3 = 1.65) => ({ action: "depth", id, x: q.x, z: q.z, name, range: range3 });
var cue = (ctx, p, type) => ctx.emit({ type, x: p.x, z: p.z, who: p.id, zone: p.zone });
var notify = (ctx, p, msg) => ctx.emit({ type: "notice", to: p.id, msg });
var escape = { x: 0, z: 20 };
function depthPoints({ self: p }) {
  const plan2 = depthPlan(p.zone);
  if (!plan2) {
    const entrance2 = depthPlan("deep-" + p.zone + "-1");
    if (!entrance2 || outer[p.zone] && !caveOpen(p, p.zone)) return [];
    return [point("entry", outer[p.zone]?.cave || threshold, "Descend \xB7 " + entrance2.name, 2.25)];
  }
  const { stage, lit } = p.depth;
  const points2 = [point("return", escape, "Return to landing", 1.75)];
  const rune = plan2.runes[p.depth.runes || 0];
  if (!stage) points2.push(rune ? point(rune.id, rune, rune.name, 1.8) : point("plate", plan2.plate, "Press rune plate"));
  if (stage >= 2 && !p.depth.drank) points2.push(point("spring", plan2.spring, "Drink from Tidewell", 2.1));
  if (stage >= 1 && !lit) points2.push(point("shrine", plan2.shrine, "Light wayshrine", 2.1));
  if (stage === 1) points2.push(point("gate", plan2.warden, "Challenge the warden", 2.75));
  if (stage === 2) points2.push(point("crossing", plan2.crossing, "Awaken the guardian", 2.2));
  return points2;
}
function depthHint(p) {
  const plan2 = depthPlan(p.zone);
  if (!plan2 || !p.depth) return "";
  const { stage, lit } = p.depth;
  const rune = plan2.runes[p.depth.runes || 0];
  if (!stage && rune) return rune.name + " / " + plan2.runes.length + " \xB7 " + (plan2.port === "rime" ? "Stand on the ice" : plan2.port === "cinder" ? "Dodge the flare" : plan2.port === "solar" ? "Hold in the light" : "Follow the marked branch");
  if (!stage) return "Find the " + (plan2.a > 0 ? "east" : "west") + " rune plate \xB7 Step on it";
  if (stage === 1) return lit ? "Slay the warden beyond the shrine" : "Cross the gate and light the central shrine";
  if (stage === 2) return "Cross the split span \xB7 awaken the guardian";
  if (stage === 3) return "Enter the sanctum \xB7 defeat the guardian";
  return p.reward ? p.reward.opened ? "Choose the portal or altar" : "Claim the chest \xB7 extract or ascend" : "Hall cleared \xB7 return to the landing";
}
function depthRespawn(p) {
  const plan2 = depthPlan(p.zone);
  if (!plan2) return null;
  return p.depth?.lit ? { x: 0, z: 1.5 } : { x: 0, z: 18 };
}
function spawn(w, run, list, props2) {
  const n = w.enemies.length;
  spawnDepth(w, run.zone, list, props2, run.plan.tier);
  for (let i = n; i < w.enemies.length; i++) w.enemies[i].depth = run.gates;
}
function advance(w, run, stage) {
  run.gates.stage = stage;
  for (const q of w.players) if (q.zone === run.zone && q.depth) q.depth.stage = stage;
}
function clean(w) {
  for (const [zone] of w.halls) {
    if (w.players.some((p) => p.zone === zone)) continue;
    w.halls.delete(zone);
    for (const field2 of ["enemies", "props", "shots", "hazards"]) w[field2] = w[field2].filter((q) => q.zone !== zone);
  }
}
function enterDepth(w, p, port, tier, ctx, go) {
  if (outer[port] && !caveOpen(p, port)) return "Discover the hidden passage on this island first.";
  if (!tuning.depth.ports.includes(port) || !Number.isInteger(tier) || tier < 1 || tier > tuning.depth.tiers) return "Unknown expedition.";
  w.halls ??= /* @__PURE__ */ new Map();
  clean(w);
  const base = "deep-" + port + "-" + tier, plan2 = depthPlan(base);
  let run = [...w.halls.values()].find((a) => a.plan === plan2 && a.gates.stage < 4 && a.zone !== p.zone);
  if (!run) {
    let zone = base, i = 1;
    while (w.halls.has(zone)) zone = base + "-" + i++;
    run = { zone, plan: plan2, gates: { stage: 0, runes: 0 }, clocks: plan2.traps.map((_, i2) => 1.2 + i2 * 0.62) };
    w.halls.set(zone, run);
    spawn(w, run, [], plan2.props);
  }
  go(run.zone, 0, 18);
  p.mode = "fight";
  p.depth = { stage: run.gates.stage, runes: run.gates.runes, lit: false, drank: false, trail: [] };
  cue(ctx, p, "travel");
  clean(w);
  return plan2.name + " \xB7 Tier " + tier + " \xB7 " + depthHint(p);
}
function touch(w, run, p, id, ctx) {
  const { plan: plan2 } = run;
  const { a, b, ambusher, lieutenant, guardian } = plan2;
  const rune = plan2.runes[run.gates.runes];
  if (rune && id === rune.id && !run.gates.stage) {
    if ((rune.hold || 0) > (p.depth.hold || 0)) return "Stay on the rune to charge it.";
    run.gates.runes++;
    for (const hero of w.players) if (hero.zone === run.zone && hero.depth) {
      hero.depth.runes = run.gates.runes;
      hero.depth.hold = 0;
    }
    const origin = { zone: p.zone, x: rune.x, z: rune.z, depth: run.gates };
    if (plan2.port === "cinder") warn2(w, origin, plan2.burst, rune.x, rune.z, 2.55, 1.35, 12 + plan2.tier * 2);
    if (plan2.port === "solar") warn2(
      w,
      origin,
      plan2.burst,
      rune.x,
      rune.z,
      3,
      1.5,
      12 + plan2.tier * 2,
      0,
      { shape: "lane", yaw: Math.PI / 2, halfWidth: 1.24, halfLength: 3 }
    );
    if (plan2.port === "falls") run.floodUntil = w.time + 8;
    if (plan2.port === "orbit") p.stamina = tuning.combat.cap;
    cue(ctx, p, "door");
    return "Seal " + run.gates.runes + " / " + plan2.runes.length + " \xB7 " + depthHint(p);
  }
  if (id === "spring" && run.gates.stage >= 2 && !p.depth.drank) {
    p.depth.drank = true;
    p.hp = p.maxHp;
    p.stamina = tuning.combat.cap;
    cue(ctx, p, "heal");
    return "Tidewell \xB7 Health and stamina restored";
  }
  if (id === "plate" && !rune && !run.gates.stage) {
    p.catalog["trap:plate"] = true;
    advance(w, run, 1);
    spawn(w, run, [
      [ambusher, a, 7.6],
      [ambusher, a - 1.4 * Math.sign(a), 1.5],
      [lieutenant, b, 0, 0, null, "Warden of " + plan2.name, true]
    ]);
    cue(ctx, p, "door");
    return "Rune gate open \xB7 Ambush ahead";
  }
  if (id === "shrine" && !p.depth.lit) {
    p.depth.lit = true;
    p.hp = p.maxHp;
    cue(ctx, p, "heal");
    return "Wayshrine lit \xB7 Health restored \xB7 Respawn here";
  }
  if (id === "gate") return "Defeat the warden to release the second seal.";
  if (id === "crossing" && run.gates.stage === 2) {
    advance(w, run, 3);
    const skin = ["briar", "admiral", "oracle"].includes(guardian) ? guardian : void 0;
    spawn(w, run, [[guardian, plan2.boss.x, plan2.boss.z, 0, skin]]);
    cue(ctx, p, "door");
    return "Sanctum open \xB7 Stand clear of charged runes";
  }
}
function depthAct(w, p, msg, ctx, go) {
  const q = depthPoints({ self: p }).find((d) => d.id === msg.id);
  if (!q) return;
  if (distance3(p, q) > q.range + 0.12) return "Move closer to the rune.";
  if (q.id === "entry") {
    const requested = msg.item ?? "1";
    if (typeof requested !== "string" || !/^[1-9]$/.test(requested) || Number(requested) > Math.max(1, p.caveTiers?.[p.zone] || 1)) return "Unlock this tier by defeating the previous guardian.";
    return enterDepth(w, p, p.zone, Number(requested), ctx, go);
  }
  if (q.id === "return") {
    const { port } = depthPlan(p.zone);
    const cave = outer[port]?.cave;
    go(port, cave?.x ?? 0, cave?.z ?? 18.5);
    delete p.depth;
    p.mode = "fight";
    cue(ctx, p, "travel");
    clean(w);
    return "Back on the landing.";
  }
  const run = w.halls?.get(p.zone);
  if (run) return touch(w, run, p, q.id, ctx);
}
function tickDepths(w, dt, ctx) {
  if (!w.halls?.size) return;
  clean(w);
  for (const run of w.halls.values()) {
    const { zone, plan: plan2, clocks, gates } = run;
    const players = w.players.filter((p) => p.zone === zone && p.hp > 0 && p.depth && !p.duel);
    if (!players.length) continue;
    if (gates.stage === 1 && w.enemies.some((m) => m.zone === zone && m.elite && m.hp <= 0)) {
      advance(w, run, 2);
      for (const p of players) notify(ctx, p, "Warden defeated \xB7 Cross the split span");
    }
    if (gates.stage === 3 && w.enemies.some((m) => m.zone === zone && m.boss && m.hp <= 0)) {
      advance(w, run, 4);
      for (const field2 of ["shots", "hazards"]) w[field2] = w[field2].filter((h) => h.zone !== zone);
      for (const m of w.enemies) if (m.zone === zone && !m.boss) {
        m.hp = 0;
        m.state = "dead";
        m.death = 1;
      }
      for (const q of w.props) if (q.zone === zone) q.hp = 0;
    }
    for (const p of players) {
      const trail = p.depth.trail;
      if (!trail.length || distance3(p, trail.at(-1)) >= 2) {
        if (trail.length === 36) trail.shift();
        trail.push({ x: Math.round(p.x * 4) / 4, z: Math.round(p.z * 4) / 4 });
      }
      const rune = plan2.runes[gates.runes];
      if (!gates.stage && rune) {
        p.depth.hold = distance3(p, rune) <= 1.8 ? (p.depth.hold || 0) + dt : 0;
        if (p.depth.hold >= (rune.hold || 0.01)) notify(ctx, p, touch(w, run, p, rune.id, ctx));
        continue;
      }
      const id = !gates.stage && distance3(p, plan2.plate) < 1.2 ? "plate" : gates.stage && !p.depth.lit && distance3(p, plan2.shrine) < 2 ? "shrine" : gates.stage === 2 && distance3(p, plan2.crossing) < 2 ? "crossing" : "";
      if (id) notify(ctx, p, touch(w, run, p, id, ctx));
    }
    if (gates.stage === 4 || w.time < run.floodUntil) continue;
    for (const [i, q] of plan2.traps.entries()) {
      const nearby2 = players.filter((p) => distance3(p, q) < 7.5);
      if (!nearby2.length || (clocks[i] -= dt) > 0) continue;
      const { x, z } = trapPosition(q, w.time);
      const yaw = q.axis === "x" ? 0 : Math.PI / 2;
      const shape = q.style === 1 ? { shape: "lane", yaw, halfWidth: 0.85, halfLength: 2.75 } : q.style === 2 ? { shape: "cone", yaw: Math.atan2(nearby2[0].x - x, nearby2[0].z - z), halfAngle: 1 } : void 0;
      const radius = [1.64, 2.75, 3.15, 2.15][q.style];
      warn2(w, { x, z, zone }, plan2.burst, x, z, radius, q.style === 3 ? 1.65 : 1.25, 9 + plan2.tier * 2, 0, shape);
      clocks[i] = 4.6 - 0.3 * plan2.tier + q.phase * 0.13;
      for (const p of nearby2) p.catalog["trap:rune"] = true;
    }
  }
}

// src/rewards.js
var distance4 = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
var report = (w, p, type, at2, extra) => w.events.push({ type, to: p.id, who: p.id, zone: p.zone, x: at2.x, z: at2.z, ...extra });
var { dry, pity, bonus, fast, cap } = tuning.loot;
function weights(tier, misses) {
  const n = Math.min(cap, Math.max(1, tier)) - 1;
  const row = [...tuning.loot.weights];
  row[0] -= 3 * n;
  row[2] += 1.5 * n;
  row[3] += n;
  row[4] += 0.5 * n;
  let shift = Math.min(100 - row[4], Math.max(0, misses - dry + 1) * pity);
  for (let i = 0; i < 4 && shift > 0; i++) {
    const take = Math.min(row[i], shift);
    row[i] -= take;
    row[4] += take;
    shift -= take;
  }
  return row;
}
function rollPrize(p, chest, rand = Math.random) {
  const row = weights(chest.tier, p.pityCounter);
  const draw = () => {
    let r = rand() * 100;
    for (let i = 0; i < 4; i++) if ((r -= row[i]) < 0) return i;
    return 4;
  };
  const grades = [draw()];
  if ((chest.stats.hits === 0 || chest.stats.time <= fast) && rand() < bonus) grades.push(draw());
  p.pityCounter = grades.includes(4) ? 0 : p.pityCounter + 1;
  let dust = chest.tier + (p.inv.orbitLens ? 2 : 0);
  const cards = grades.sort((a, b) => b - a).map((index2) => {
    const rarity = rarities[index2], key2 = "loot:" + chest.kind + ":" + rarity;
    const duplicate = !!p.catalog[key2];
    if (duplicate) dust++;
    p.catalog[key2] = true;
    return { kind: chest.kind, rarity, item: prizes[chest.kind][index2], count: 1, duplicate };
  });
  p.inv.raidDust = (p.inv.raidDust || 0) + dust;
  return { cards, dust, rarity: cards[0].rarity };
}
function position(w, zone, x, z, avoid = []) {
  for (let r = 0; r <= 6; r += 0.5) for (let i = 0; i < (r ? 12 : 1); i++) {
    const q = { x: x + Math.sin(i * Math.PI / 6) * r, z: z + Math.cos(i * Math.PI / 6) * r };
    if (valid(zone, q.x, q.z) && avoid.every((a) => distance4(a, q) > 2.75) && !w.props.some((a) => a.zone === zone && a.hp > 0 && distance4(q, a) < 2)) return q;
  }
  return { x, z };
}
function victory(w, p, m, stats) {
  const tier = isDepth(m.zone) ? depthTier(m.zone) : 1;
  if (isDepth(m.zone)) {
    const port = depthPort(m.zone);
    p.caveTiers ??= {};
    p.caveTiers[port] = Math.max(unlockedTier(p, port), Math.min(cap, tier + 1));
  }
  progress(p, "kill", m.kind, 1, true);
  w.rewardCheckpoint = true;
  const spoils = bounty(p, m.kind, tier);
  const token = { spoils, kind: m.kind, ordinal: p.bosses[m.kind], tier, stats, id: String(++p.chestSerial), opened: false };
  p.parcels.push(token);
  p.catalog["enemy:" + m.kind] = true;
  const center = isDepth(m.zone) ? { x: 0, z: -29 } : m;
  const chest = position(w, m.zone, center.x, center.z);
  const portal = position(w, m.zone, chest.x - 3.6, chest.z + 1, [chest]);
  const altar = position(w, m.zone, chest.x + 3.6, chest.z + 1, [chest, portal]);
  p.reward = { ...token, ...chest, zone: m.zone, portal, altar };
  p.raidLog = { ...stats, kind: m.kind, tier, spoils };
  report(w, p, "victory", m, { boss: true, stats });
}
function recoverChests(p) {
  if (p.reward?.zone !== p.zone || p.hp <= 0 && !isDepth(p.zone)) {
    p.reward = null;
    p.confirm = null;
  }
  if (p.zone === "harbor" && p.parcels.length && (!p.reward || p.reward.opened)) {
    const token = p.parcels[0];
    p.reward = { ...token, zone: "harbor", x: 2, z: 15 };
  }
}
function rewardPoints(p) {
  const c = p.reward;
  if (!c || c.zone !== p.zone) return [];
  const list = [];
  const add2 = (id, q, name) => {
    if (!q) return;
    list.push({ action: "reward", id, x: q.x, z: q.z, range: 2.25, name: p.confirm?.id === id ? "Confirm \xB7 " + name : name });
  };
  if (!c.opened) add2("chest", c, "Open treasure");
  add2("portal", c.portal, "Extract to Accord");
  if (!outports[p.zone] || caveOpen(p, p.zone)) add2("altar", c.altar, !isDepth(p.zone) ? "Enter Tier I" : c.tier === cap ? "Replay Tier V" : "Ascend \xB7 Tier " + (c.tier + 1));
  return list;
}
function rewardAct(w, p, msg, ctx, go) {
  const c = p.reward, id = msg.id;
  const q = rewardPoints(p).find((a) => a.id === id);
  if (!q || distance4(p, q) > q.range + 0.12) return "Step closer to the pedestal.";
  if (id === "chest") {
    const i = p.parcels.findIndex((a) => a.id === c.id);
    if (i < 0 || c.opened) return;
    const baseline = grantTreasure(p, c.kind, c.ordinal) + claimBonus(p, c) + (p.inv.solarCoin ? " \xB7 +10 bonus crystals" : "") + (p.inv.magmaCore ? " \xB7 +2 fire flasks" : "");
    if (p.inv.magmaCore) p.inv.bomb = (p.inv.bomb || 0) + 2;
    if (p.inv.solarCoin) p.inv.crystal += 10;
    w.rewardCheckpoint = true;
    for (const key2 of [...Object.values(outports).map((q2) => q2.relic), "roseheart", "fuse", "deepEye", "ironSeal", "feather", "crownstone", "gift"])
      if (p.inv[key2]) p.catalog["relic:" + key2] = true;
    const result = rollPrize(p, c);
    p.parcels.splice(i, 1);
    Object.assign(c, { opened: true, openedAt: w.time, rarity: result.rarity });
    p.raidLog = { ...c.stats, kind: c.kind, tier: c.tier, spoils: c.spoils, ...result, baseline };
    report(w, p, "chest", c, result);
    return "Added to the Codex \xB7 " + result.cards.map((a) => a.item).join(" + ");
  }
  if (!p.confirm || p.confirm.id !== id || p.confirm.chest !== c.id || w.time > p.confirm.until) {
    p.confirm = { id, chest: c.id, at: w.time, until: w.time + 6 };
    return "Press again to confirm." + (!c.opened ? " Your chest will wait at the harbor." : "");
  }
  if (w.time - p.confirm.at < 0.65) return "Wait for the rune to light.";
  p.confirm = null;
  if (id === "portal") {
    go("harbor", 0, 14);
    p.mode = "farm";
    p.hp = p.maxHp;
    return "Extracted safely \xB7 Lumina Harbor";
  }
  const tier = isDepth(p.zone) ? Math.min(cap, c.tier + 1) : 1;
  return enterDepth(w, p, depthPort(p.zone), tier, ctx, go);
}
function tickRewards(w, p) {
  recoverChests(p);
  if (p.confirm) {
    const q = rewardPoints(p).find((a) => a.id === p.confirm.id);
    if (!q || distance4(p, q) > q.range + 0.12 || w.time > p.confirm.until) p.confirm = null;
  }
}

// src/arena.js
var { sin: sin4, cos: cos5, atan2: atan24, hypot: hypot4, max: max6, min: min6, round: round2 } = Math;
var worlds2 = /* @__PURE__ */ new WeakMap();
var saved = /* @__PURE__ */ new WeakMap();
var ring = (p) => Number.isFinite(p.x + p.z) && hypot4(p.x, p.z + 2) <= 13;
var distance5 = (a, b) => hypot4(b.x - a.x, b.z - a.z);
var facing2 = (a, b) => atan24(b.x - a.x, b.z - a.z);
var inside = (p) => p.zone === "arena" && ring(p) && !p.travel;
var reach2 = (p) => p.job === "Ranger" ? 6.7 : p.job === "Mage" ? 5.6 : p.job === "Rogue_Hooded" ? 4.1 : 2.83;
var slots = ["skill", "support", "ultimate"];
var powers = { Knight: [17, 0, 30], Mage: [24, 18, 40], Barbarian: [22, 17, 35], Ranger: [18, 0, 29], Rogue: [22, 18, 43], Rogue_Hooded: [21, 17, 37] };
var weapon = { Knight: [11, 13, 17], Mage: [11, 14, 18], Barbarian: [12, 15, 19], Ranger: [10, 13, 17], Rogue: [12, 15, 19], Rogue_Hooded: [11, 14, 18] };
var cost = (p, n) => {
  p.stamina = max6(0, p.stamina - n);
  p.staminaDelay = 0.55;
};
var protectedFields = ["maxHp", "auto", "charge", "companion", "mount", "buff", "x", "z", "mode", "yaw", "zone"];
function data(w) {
  if (!worlds2.has(w)) worlds2.set(w, { waiting: [], matches: /* @__PURE__ */ new Set(), pair: /* @__PURE__ */ new Map() });
  return worlds2.get(w);
}
function remember(p) {
  saved.set(p, Object.fromEntries(protectedFields.map((k) => [k, p[k]])));
}
function lobby(p) {
  initFighter(p);
  Object.assign(p, {
    zone: "arena",
    x: 0,
    z: 18,
    yaw: Math.PI,
    dx: 0,
    dz: 0,
    sprint: false,
    moving: false,
    travel: null,
    fishing: null,
    dead: 0,
    mode: "fight",
    auto: false,
    companion: "",
    mount: "",
    hp: p.maxHp,
    stun: 0
  });
}
function restore(p) {
  const original = saved.get(p);
  if (!original) return;
  initFighter(p);
  Object.assign(p, original, { hp: original.maxHp, dx: 0, dz: 0, sprint: false, moving: false, travel: null, fishing: null, dead: 0 });
  delete p.arena;
  delete p.stun;
  saved.delete(p);
}
function arenaPersist(p, out) {
  const original = saved.get(p);
  if (original) {
    Object.assign(out, original, { hp: original.maxHp });
    delete out.charge;
    delete out.yaw;
  } else if (out.zone === "arena") {
    Object.assign(out, { zone: "harbor", x: 0, z: 5, mode: "farm", hp: out.maxHp });
  }
  delete out.arena;
  delete out.stun;
  return out;
}
var arenaSafe = (p) => p.arena?.state !== "fight" || !inside(p);
var other = (m, p) => m.a === p ? m.b : m.a;
function members(m, fn) {
  fn(m.a);
  if (!m.training) fn(m.b);
}
function event2(m, at2, type, extra = {}) {
  members(m, (p) => m.world.events.push({ zone: "arena", to: p.id, x: at2.x, z: at2.z, who: at2.id, type, ...extra }));
}
function say(w, p, msg) {
  w.events.push({ type: "notice", to: p.id, msg });
}
function arenaPeer(w, p) {
  const m = data(w).pair.get(p);
  if (!m) return [];
  const { id, name, job, x, z, yaw, hp, maxHp, mode, level, moving, roll, attack, block, shield, hit, gear, attire, outfit, look } = other(m, p);
  return [{ id, name, job, x, z, yaw, hp, maxHp, mode, level, moving, roll, attack, block, shield, hit, gear, attire, outfit, look: publicLook(look), zone: "arena" }];
}
function finish2(m, winner, reason) {
  const d = data(m.world);
  if (!d.matches.delete(m)) return;
  members(m, (p) => {
    d.pair.delete(p);
    const base = saved.get(p);
    if (base) p.maxHp = base.maxHp;
    const result = winner ? winner === p ? "Victory" : "Defeat" : reason || "Draw";
    lobby(p);
    p.arena = { ...p.arena, state: "result", remaining: 0, result };
    say(m.world, p, result + " \xB7 Health restored. Your pack is safe.");
  });
}
function removeQueue(w, p) {
  const list = data(w).waiting, i = list.indexOf(p);
  if (i !== -1) list.splice(i, 1);
}
function arenaLeave(w, p, reason = "Opponent disconnected") {
  if (!p) return;
  removeQueue(w, p);
  const m = data(w).pair.get(p);
  if (m) finish2(m, null, reason);
  restore(p);
}
function start(w, a, b) {
  const training = !b;
  b ||= { name: "Orra \xB7 Sparring guide", id: -1, job: "Knight", gear: 0, level: 1, outfit: "", maxHp: 140 };
  const m = { world: w, a, b, training, remaining: 3, state: "countdown", pending: /* @__PURE__ */ new Map(), buffer: /* @__PURE__ */ new Map(), think: 0.5, turn: 0 };
  const d = data(w);
  d.matches.add(m);
  members(m, (p) => d.pair.set(p, m));
  for (const p of [a, b]) {
    const rival = other(m, p);
    p.maxHp = p.job === "Knight" ? 212 : 204;
    lobby(p);
    p.z = p === a ? 1 : -5;
    p.yaw = p === a ? Math.PI : 0;
    p.target = rival.id;
    p.arena = { state: "countdown", training, opponent: rival.name, remaining: 3, result: "" };
  }
  event2(m, a, "draw");
}
function enroll(w, p, item) {
  if (item === "leave") {
    if (p.zone !== "arena") return;
    arenaLeave(w, p, "Opponent withdrew");
    return "Returned to Lumina Harbor.";
  }
  if (item !== "train" && item !== "queue") return;
  if (p.zone === "arena") {
    if (!["queued", "result"].includes(p.arena?.state)) return "Leave the current bout first.";
    if (p.arena.state === "queued" && item === "queue") return "Already looking for a challenger.";
    removeQueue(w, p);
  } else {
    if (p.zone !== "harbor" || p.travel || p.hp <= 0) return "Join Sunspire Arena from Lumina Harbor.";
    remember(p);
  }
  lobby(p);
  if (item === "train") {
    start(w, p);
    return;
  }
  const waiting = data(w).waiting;
  while (waiting.length) {
    const q = waiting.shift();
    if (q !== p && q.id !== p.id && q.zone === "arena" && q.arena?.state === "queued" && w.players.includes(q)) {
      start(w, q, p);
      return;
    }
  }
  waiting.push(p);
  p.arena = { state: "queued", training: false, opponent: "", result: "", remaining: 120 };
  return "Waiting for another player who has opted in.";
}
var charge = (p, n) => {
  p.charge = min6(100, p.charge + n);
};
function heal2(m, p, power) {
  const amount2 = min6(power, p.maxHp - p.hp);
  if (amount2 > 0) {
    p.hp += amount2;
    event2(m, p, "heal", { amount: amount2 });
  }
}
function strike2(m, p, action) {
  const q = other(m, p);
  if (!inside(q) || !inside(p) || m.state !== "fight" || p.hp <= 0 || q.hp <= 0) return;
  if (action === "unblock") {
    p.block = false;
    p.parry = 0;
    return;
  }
  if (action === "cycle" || action === "reverse") {
    p.target = q.id;
    return;
  }
  if (action === "auto") {
    p.auto = !p.auto;
    return "Auto-strike " + (p.auto ? "on" : "off");
  }
  if (action === "bomb" || action === "potion") return "Duels use class abilities only. No consumables.";
  if (p.stun > 0 || p.roll > 0 || p.cd[action] > 0) return;
  if (action === "block") {
    if (!p.block && p.stamina < 12) return "Recover stamina to guard.";
    if (!p.block && !p.parryCD) {
      p.parry = 0.205;
      p.parryCD = 0.74;
    }
    m.pending.delete(p);
    m.buffer.delete(p);
    p.attack = 0;
    p.block = true;
    return;
  }
  if (action === "roll") {
    if (p.stamina < 28) return "Recover stamina to dodge.";
    cost(p, 28);
    p.rollYaw = hypot4(p.dx || 0, p.dz || 0) > 0.01 ? atan24(p.dx || 0, p.dz || 0) : facing2(q, p);
    p.roll = 0.4;
    p.invuln = 0.34;
    p.cd.roll = 1.16;
    p.attack = 0;
    p.block = false;
    p.parry = 0;
    m.pending.delete(p);
    m.buffer.delete(p);
    event2(m, p, "roll", { yaw: p.rollYaw });
    return;
  }
  const slot = slots.indexOf(action);
  if (action !== "attack" && slot < 0) return;
  if (p.block) return;
  const spell2 = abilities(p.job)[slot];
  const range3 = spell2?.range ?? reach2(p);
  if (spell2?.damage !== 0 && distance5(p, q) > range3) return "Opponent out of range.";
  if (action === "ultimate" && p.charge < 100) return "Build 100 charge first.";
  if (p.cd.attack > 0 || m.pending.has(p)) {
    if (spell2) m.buffer.set(p, action);
    return;
  }
  p.yaw = facing2(p, q);
  p.attack = 0.37;
  p.cd.attack = spell2 ? 0.62 : 0.54;
  if (spell2) {
    p.cd[action] = spell2.cooldown;
    if (action === "ultimate") p.charge = 0;
    event2(m, p, "skill", { element: spell2.element, r: spell2.radius });
    if (spell2.shield) p.shield = max6(p.shield, spell2.shield * 0.5);
    if (spell2.heal) heal2(m, p, Math.ceil(spell2.heal * 0.4));
    if (!spell2.damage) return;
  } else {
    const e = { yaw: p.yaw, combo: p.combo % 3 + 1 };
    if (reach2(p) > 4) Object.assign(e, { bolt: p.job === "Ranger" ? "bolt" : "star", tx: q.x, tz: q.z, ty: 1.1 });
    event2(m, p, "attack", e);
  }
  m.pending.set(p, { slot, range: range3, t: spell2 ? 0.31 : 0.235, spell: spell2 });
}
function resolve(m, p, s, renew) {
  const q = other(m, p);
  if (!inside(p) || !inside(q) || q.invuln > 0 || distance5(p, q) > s.range + 0.18) return;
  if (q.block && q.parry > 0) {
    q.parry = 0;
    charge(q, 25);
    q.stamina = min6(100, q.stamina + 18);
    p.stun = 0.55;
    p.combo = 0;
    p.attack = 0;
    p.block = false;
    event2(m, q, "parry", { yaw: q.yaw });
    return;
  }
  const spell2 = s.spell;
  const combo = p.combo % 3 + 1;
  let damage2 = spell2 ? powers[p.job][s.slot] : weapon[p.job][combo - 1];
  if (spell2?.finisher) damage2 += 4 * p.combo + (q.hp / q.maxHp < 0.35 ? 7 : 0);
  if (!spell2) {
    p.combo = combo;
    p.comboWindow = 1.9;
  }
  if (spell2?.finisher) p.combo = 0;
  if (spell2?.build) {
    p.combo = min6(3, p.combo + spell2.build);
    p.comboWindow = 4;
  }
  if (s.slot !== 2) charge(p, spell2 ? 16 : 12);
  if (!spell2 && p.job === "Ranger") renew.push(p);
  if (q.block) event2(m, q, "block", { yaw: q.yaw });
  const amount2 = min6(q.hp, max6(1, round2(damage2 * (q.block ? 0.32 : 1) * (q.shield > 0 ? 0.65 : 1))));
  if (q.block) {
    cost(q, 16);
    if (!q.stamina) q.block = false;
  }
  q.hp -= amount2;
  q.hit = 0.17;
  if (!q.block && (!spell2 && combo === 3 || s.slot === 2)) {
    const dir = facing2(p, q);
    q.vx = sin4(dir) * 6;
    q.vz = cos5(dir) * 6;
  }
  if (spell2?.interrupt && !q.block) q.stun = 0.26;
  event2(m, q, "hit", { amount: amount2, ally: true, heavy: amount2 >= 18 });
}
function arenaAct(w, p, msg, ctx) {
  if (!p || !w.players.includes(p) || p.travel || p.hp <= 0) return;
  if (msg.action === "arena") return enroll(w, p, msg.item);
  if (p.zone !== "arena") return;
  const m = data(w).pair.get(p);
  if (!m || m.state !== "fight") return;
  if (msg.action === "block" && !p.block) p.input = w.time;
  return strike2(m, p, msg.action);
}
function guide2(m, dt) {
  const p = m.b, q = m.a, d = distance5(p, q);
  p.yaw = facing2(p, q);
  p.moving = !p.stun && !p.block && !p.roll && d > 2.1;
  if (p.moving) {
    const v = dt * 3.15;
    p.x += sin4(p.yaw) * v;
    p.z += cos5(p.yaw) * v;
  }
  m.think -= dt;
  if (m.think > 0) return;
  p.block = false;
  m.think = 0.7;
  if (d > 3.5) return;
  m.turn++;
  if (m.turn % 6 === 0) {
    strike2(m, p, "block");
    m.think = 0.44;
  } else if (m.turn % 5 === 0) strike2(m, p, "roll");
  else strike2(m, p, m.turn % 4 === 0 ? "skill" : "attack");
}
function advance2(m, dt, ctx) {
  const { a, b } = m;
  if (!inside(a) || !inside(b)) {
    finish2(m, null, "Left the ring");
    return;
  }
  m.remaining = max6(0, m.remaining - dt);
  if (m.state === "countdown" && m.remaining < 1e-6) {
    m.state = "fight";
    m.remaining = 90;
    event2(m, a, "quest");
  }
  for (const p of [a, b]) {
    p.arena.remaining = m.remaining;
    p.arena.state = m.state;
    if (m.state === "countdown") {
      p.x = 0;
      p.z = p === a ? 1 : -5;
      p.dx = p.dz = 0;
      p.moving = false;
      continue;
    }
    for (const k of ["stun", "parry", "parryCD", "comboWindow", "shield", "attack", "invuln", "hit", "roll"]) p[k] = max6(0, p[k] - dt);
    for (const k in p.cd) p.cd[k] = max6(0, p.cd[k] - dt);
    if (!p.comboWindow) p.combo = 0;
    if (p.stun > 0) p.block = false;
    p.staminaDelay = max6(0, p.staminaDelay - dt);
    if (p.block) {
      cost(p, dt * 8);
      if (!p.stamina) p.block = false;
    } else if (!p.staminaDelay) p.stamina = min6(100, p.stamina + 20 * dt);
    if (!p.roll) p.yaw = facing2(p, other(m, p));
    const speed = p.roll ? 10.4 : 0;
    if (speed || hypot4(p.vx, p.vz) > 0.02) {
      ctx.move(p, dt * (speed * sin4(p.rollYaw) + p.vx), dt * (speed * cos5(p.rollYaw) + p.vz));
      p.vx *= Math.exp(-dt * 10);
      p.vz *= Math.exp(-dt * 10);
    }
    if (m.buffer.has(p) && !p.cd.attack && !p.stun) {
      const action = m.buffer.get(p);
      m.buffer.delete(p);
      strike2(m, p, action);
    }
    if (p.auto && distance5(p, other(m, p)) <= reach2(p)) strike2(m, p, "attack");
  }
  if (m.state !== "fight") return;
  if (m.training) guide2(m, dt);
  if (!inside(a) || !inside(b)) {
    finish2(m, null, "Left the ring");
    return;
  }
  const ready = [];
  for (const [p, s] of m.pending) {
    s.t -= dt;
    if (s.t > 1e-6) continue;
    m.pending.delete(p);
    if (!p.stun) ready.push([p, s]);
  }
  const renew = [];
  for (const [p, s] of ready) resolve(m, p, s, renew);
  for (const p of renew) if (p.hp > 0) heal2(m, p, 1);
  if (!a.hp || !b.hp || m.remaining < 1e-6) {
    const difference = a.hp / a.maxHp - b.hp / b.maxHp;
    finish2(m, difference === 0 ? null : difference > 0 ? a : b);
  }
}
function tickArena(w, dt, ctx) {
  const d = worlds2.get(w);
  if (!d) return;
  for (const p of [...d.waiting]) {
    if (!w.players.includes(p) || p.zone !== "arena") {
      arenaLeave(w, p);
      continue;
    }
    if ((p.arena.remaining -= dt) <= 0) {
      arenaLeave(w, p);
      say(w, p, "No challenger yet. Try training or join the queue again.");
    }
  }
  for (const m of d.matches) {
    if (!w.players.includes(m.a) || !m.training && !w.players.includes(m.b)) {
      arenaLeave(w, !w.players.includes(m.a) ? m.a : m.b);
      continue;
    }
    advance2(m, dt, ctx);
  }
}

// src/crew.js
var mates = /* @__PURE__ */ new WeakMap();
var invitations = /* @__PURE__ */ new WeakMap();
var nextOffer = /* @__PURE__ */ new WeakMap();
var notify2 = (w, p, msg) => w.events.push({ type: "notice", to: p.id, msg });
var card = (p) => ({ id: p.id, name: p.name, job: p.job });
function pending(w, p) {
  const i = invitations.get(p);
  return i && i.expires > w.time && w.players.includes(i.from) && !mates.has(i.from) && !mates.has(p) ? i.from : null;
}
function crewView(w, p) {
  const q = mates.get(p), offer2 = pending(w, p);
  if (q) return { mate: { ...card(q), zone: q.zone, hp: q.hp, maxHp: q.maxHp, heading: q.travel?.to } };
  return offer2 ? { invite: card(offer2) } : {};
}
function disband(w, p) {
  if (!p) return;
  const q = mates.get(p);
  invitations.delete(p);
  for (const a of w.players) if (invitations.get(a)?.from === p) invitations.delete(a);
  if (q) {
    mates.delete(p);
    mates.delete(q);
    notify2(w, q, p.name + " left the crew.");
  }
}
function crewAct(w, p, { id, item }) {
  const mate = mates.get(p);
  if (item === "leave") {
    disband(w, p);
    return "Crew disbanded.";
  }
  if (item === "decline") {
    invitations.delete(p);
    return "Invitation dismissed.";
  }
  if (mate) {
    if (item !== "aid" || mate.id !== id) return "You already have a sailing partner.";
    if (mate.zone !== p.zone || !sameEstate(w, p, mate) || mate.travel || mate.hp <= 0 || Math.hypot(p.x - mate.x, p.z - mate.z) > 7) return "Move within 7 m of your partner.";
    if (!p.inv.potion || p.cd.potion > 0 || mate.hp >= mate.maxHp) return "Check your tonics, cooldown and partner\u2019s health.";
    const amount2 = Math.min(35, mate.maxHp - mate.hp);
    p.inv.potion--;
    p.cd.potion = 8;
    mate.hp += amount2;
    aidCredit(w, p, mate);
    w.events.push({ type: "heal", zone: p.zone, x: mate.x, z: mate.z, who: mate.id, amount: Math.ceil(amount2) });
    notify2(w, mate, p.name + " shared a tonic.");
    return "Tonic shared with " + mate.name;
  }
  const q = w.players.find((a) => a.id === id && a !== p);
  if (!q || q.zone !== p.zone || !sameEstate(w, p, q) || q.travel || q.hp <= 0 || mates.has(q)) return "Meet an available player on the same shore.";
  if (item === "accept") {
    if (pending(w, p) !== q) return "That invitation expired.";
    invitations.delete(p);
    invitations.delete(q);
    mates.set(p, q);
    mates.set(q, p);
    notify2(w, q, p.name + " joined your crew.");
    return "You joined " + q.name + "\u2019s crew.";
  }
  if (item !== "invite") return;
  if ((nextOffer.get(p) || 0) > w.time || pending(w, q)) return "Give them a moment to answer.";
  invitations.set(q, { from: p, expires: w.time + 40 });
  nextOffer.set(p, w.time + 12);
  notify2(w, q, p.name + " invited you to a crew. Tap Crew or press G.");
  return "Invitation sent \xB7 40 seconds to accept";
}

// src/sim.js
var jobs = ["Knight", "Mage", "Ranger", "Barbarian", "Rogue", "Rogue_Hooded"];
var labels = ["Bastion", "Arcanist", "Lifebinder", "Firebrand", "Nightblade", "Shade"];
var dist4 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
var indoors = (id) => !!atelier(id) || houses.some((h) => h.id === id);
var isSafe = (p) => raiding(p) ? false : p.zone === "arena" ? arenaSafe(p) : ["sea", "harbor", "settlement"].includes(p.zone) || indoors(p.zone) || p.z > 15;
var castleLanding = (zone) => (zone === "bellspire" || Object.hasOwn(bellRooms, zone)) && valid(zone, 0, 18);
var xpGoal = (p) => 60 + 40 * p.level;
var voyage = 3.6;
function createWorld() {
  const w = { players: [], time: 0, events: [] };
  initCombat(w);
  initSiege(w);
  return w;
}
var walks2 = /* @__PURE__ */ new WeakMap();
var weather2 = ["Clear", "Snow", "Clear", "Mist", "Rain", "Clear"];
function clock(w) {
  return { time: w.time, weather: weather2[Math.floor(w.time / 85) % weather2.length], hour: (9 + w.time / 40) % 24 };
}
function emit3(w, p, type, extra = {}) {
  w.events.push({ type, x: p.x, z: p.z, zone: p.zone, who: p.id, ...extra });
}
function notice2(w, p, msg) {
  if (msg) w.events.push({ type: "notice", to: p.id, msg });
}
function context(w) {
  return {
    ...clock(w),
    boss: (p, m, stats) => victory(w, p, m, stats),
    move: (p, dx, dz) => move(w, p, dx, dz),
    emit: (e) => w.events.push(e),
    progress(p, type, item, n = 1, tier = 1, elite = false) {
      const message = progress(p, type, item, n);
      if (type === "kill") p.xp += (bossKinds.includes(item) ? bountyXP(item, tier) : patrolXP(item, tier, elite)) + (p.inv.deepEye ? 5 : 0);
      return message;
    }
  };
}
function join(w, id, saved2, opts = {}) {
  const p = {
    name: opts.name,
    job: opts.job,
    zone: "harbor",
    x: 0,
    z: 5,
    mode: "farm",
    level: 1,
    xp: 0,
    inv: { crystal: 20, potion: 3, bomb: 2 },
    gear: 0,
    bosses: {},
    auto: true,
    companion: "Fox",
    ...migrateSave(saved2 ?? {}),
    id,
    yaw: Math.PI,
    dx: 0,
    dz: 0,
    moving: false,
    sprint: false,
    travel: null,
    input: 0,
    actionAt: 0,
    fishing: null,
    dead: 0
  };
  p.name = String(p.name || "Wayfarer").normalize("NFKC").replace(/[^\p{L}\p{N} _'’-]/gu, "").trim().slice(0, 18) || "Wayfarer";
  if (!jobs.includes(p.job)) p.job = "Knight";
  delete p.harborFight;
  if (p.zone === "harbor") p.mode = "farm";
  if (p.zone === "settlement" && Math.abs(p.x) <= 5.85 && p.z >= -22 && p.z < -15 && !valid(p.zone, p.x, p.z)) Object.assign(p, { x: 0, z: -16 });
  if (p.zone === "arena" || !Object.hasOwn(solids, p.zone) || !valid(p.zone, p.x, p.z) || !isSafe(p)) {
    if (castleLanding(p.zone)) Object.assign(p, { x: 0, z: 18, mode: "fight" });
    else Object.assign(p, { zone: "harbor", x: 0, z: 5, mode: "farm" });
  }
  p.maxHp = (p.job === "Knight" ? 140 : 100) + (p.level - 1) * 6;
  p.hp = Math.min(p.maxHp, p.hp > 0 ? p.hp : p.maxHp);
  initDuels(w, p);
  initFighter(p);
  initTown(p);
  initRide(p);
  initSettlement(p);
  if (collidesDecor(p, p.x, p.z)) Object.assign(p, { x: 0, z: 5 });
  initFrontier(p);
  p.caveTiers = Object.fromEntries(tuning.depth.ports.map((port) => [port, unlockedTier(p, port)]));
  fitAttire(p);
  initFleet(p);
  recoverChests(p);
  notice2(w, p, catchUpGarden(p, p.savedAt));
  if (p.reward) notice2(w, p, "Unopened treasure \xB7 Collect at the harbor steps.");
  w.players.push(p);
  return p;
}
function leave(w, id) {
  const p = w.players.find((a) => a.id === id);
  duelLeave(w, p);
  disband(w, p);
  arenaLeave(w, p);
  w.players = w.players.filter((p2) => p2.id !== id);
}
function persist(p) {
  const saved2 = { ...p, savedAt: Date.now() };
  duelPersist(p, saved2);
  delete saved2.harborFight;
  delete saved2.activity;
  if (saved2.zone === "harbor") saved2.mode = "farm";
  for (const key2 of ["id", "depth", "reward", "confirm", "stamina", "staminaDelay", "boost", "boosting", "surge", "startled", "spinGrace", "walkDistance", "travel", "fishing", "input", "target", "cd", "order", "dx", "dz", "vx", "vz", "block", "attack", "roll", "moving", "ward", "actionAt", "dead", "hit", "sprint", "doorAt", "shield", "invuln", "parry", "parryCD", "combo", "charge", "buffUntil", "action", "lastEmote", "gesture", "gestureUntil", "lastChat", "pathAt"]) delete saved2[key2];
  return structuredClone(arenaPersist(p, saved2));
}
function drain(w) {
  return w.events.splice(0);
}
function snapshot(w, id) {
  const p = w.players.find((a) => a.id === id);
  if (!p) return null;
  const here = (a) => a.zone === p.zone;
  const encounter = (a) => here(a) && (p.zone !== "harbor" || raiding(p));
  const players = p.zone === "arena" ? arenaPeer(w, p) : w.players.filter((q) => q !== p && here(q) && (sameEstate(w, p, q) || p.duel?.rival === q.id)).map(({ id: id2, look, hit, x, z, yaw, name, job, hp, maxHp, mode, moving, attack, roll, block, level, shield, gesture, gestureUntil, attire, outfit, gear, travel, mount, zone, museumTitle }) => ({ museumTitle, id: id2, look: publicLook(look), hit, x, z, yaw, name, job, hp, maxHp, mode, moving, attack, roll, block, level, shield, gesture, gestureUntil, attire, outfit, gear, travel, mount, zone }));
  if (p.zone === "sea") for (const remote of players) {
    const source2 = w.players.find((r) => r.id === remote.id);
    if (source2) remote.fleet = fleetView(source2);
  }
  return {
    ...clock(w),
    ...duelView(w, p, players),
    ...settlementView(w, p),
    ...siegeView(w, p),
    ...harborView(w, p),
    ...crewView(w, p),
    self: p,
    players,
    online: w.players.length,
    enemies: w.enemies.filter(encounter).map(({ hits, sequence, taunt, stagger, seed, rest, ...e }) => e),
    props: w.props.filter(here),
    hazards: w.hazards.filter(encounter),
    shots: w.shots.filter(encounter)
  };
}
function points(s) {
  const p = s.self;
  if (p.zone === "sea") return seaPoints(p);
  if (p.zone === "arena") return [];
  if (atelier(p.zone)) return indoorPoints(atelier(p.zone));
  if (indoors(p.zone)) {
    const [action, name] = { home: ["decorate", "Decorate"], chalet: ["rest", "Warm by the fire"], manor: ["rest", "Rest"], library: ["lore", "Read the Accord"], inn: ["rest", "Have supper"], market: ["market", "Browse goods"], forge: ["craft", "Use forge"] }[p.zone];
    return [{ ...exit, action: "exit", name: "Leave house", range: 1.95, id: "out" }, { x: 0, z: -0.8, action, name, id: "inside", range: 3 }];
  }
  const extras = [...rewardPoints(p), ...depthPoints(s)];
  if (bellRooms[p.zone]) return [...extras, ...bellPoints(p)];
  if (isDepth(p.zone)) return extras;
  const list = [...extras, { ...dock, action: "ferry", name: "Board ferry", range: 3.3, id: "dock" }];
  list.push(...bellPoints(p), ...stationPoints(p));
  if (p.zone === "gale") list.push(...siegePoints(s));
  list.push(...surveyPoints(s));
  if (outports[p.zone]) list.push(...frontierPoints(s), ...districtsByPort[p.zone].map((h) => h.door));
  if (p.zone === "settlement") list.push(...settlementPoints(s));
  if (p.zone === "harbor" && !raiding(p)) addDistrictPoints(list, p);
  if (p.zone === "harbor" && !raiding(p)) list.push(
    museum,
    ...wharves,
    ...houses.map((h) => ({ ...entrance(h), name: h.name, action: "enter", range: 2.25, id: h.id })),
    ...sites.map((q) => ({ ...q, range: 2.4, action: q.id === "pond" ? "fish" : "gather" })),
    ...plots.map((q) => ({ ...q, range: 1.62, action: "plot", name: p.plots[q.id].ready ? "Harvest" : p.plots[q.id].crop ? p.plots[q.id].water ? "Check crop" : "Water" : "Plant seed" })),
    ...npcList(s).map((n) => ({ ...n, action: "talk", range: 2.9 }))
  );
  return list;
}
function stop(p) {
  walks2.delete(p);
  Object.assign(p, { dx: 0, dz: 0, vx: 0, vz: 0, moving: false, block: false, target: null, roll: 0, attack: 0, combo: 0, fishing: null });
}
function relocate(w, p, zone, x, z) {
  if (zone !== p.zone) {
    delete p.activity;
    delete p.depth;
    p.reward = null;
    p.confirm = null;
  }
  stop(p);
  Object.assign(p, { mount: "", x, z, zone, travel: null, yaw: Math.PI, doorAt: w.time + 0.28 });
}
function move(w, p, dx, dz) {
  if (!Number.isFinite(dx + dz) || Math.abs(dx) + Math.abs(dz) > 100) return;
  const can = (x, z) => valid(p.zone, x, z) && depthFree(p, x, z) && !collidesDecor(p, x, z) && !blockedByProp(w, p.zone, x, z);
  const n = Math.ceil(Math.hypot(dx, dz) / 0.25);
  for (let i = 0; i < n; i++) {
    if (can(p.x + dx / n, p.z)) p.x += dx / n;
    if (can(p.x, p.z + dz / n)) p.z += dz / n;
  }
}
function command(w, id, msg) {
  const p = w.players.find((a2) => a2.id === id);
  if (!p || !msg || p.travel || p.hp <= 0) return;
  if (p.duel && p.duel.state !== "fight" && msg.type !== "act") return;
  if (p.zone === "arena" && msg.type !== "act" && (p.arena?.state !== "fight" || p.stun > 0)) return;
  if (msg.type === "walk") {
    const limit = p.zone === "sea" ? seaLimit : p.zone === "harbor" ? capital.east : 40;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z) || Math.abs(msg.x) > limit || Math.abs(msg.z) > limit || w.time < (p.pathAt || 0)) return;
    p.pathAt = w.time + 0.15;
    const steps = path2(p, { x: msg.x, z: msg.z, range: Math.min(2, Math.max(0.3, Number(msg.range) || 0.3)) }, w.props.filter((q2) => q2.zone === p.zone));
    if (steps.length) walks2.set(p, { steps, until: w.time + (p.zone === "sea" ? 75 : p.zone === "harbor" ? 76 : isDepth(p.zone) ? 38 : 26) });
    return;
  }
  if (msg.type === "move") {
    walks2.delete(p);
    if (!Number.isFinite(msg.dx) || !Number.isFinite(msg.dz)) return;
    const n = Math.max(1, Math.hypot(msg.dx, msg.dz));
    p.dx = msg.dx / n;
    p.dz = msg.dz / n;
    p.input = w.time;
    p.sprint = !!msg.sprint;
    if (p.zone !== "sea" && Number.isFinite(msg.yaw) && !p.target && !p.roll && !p.attack) p.yaw = msg.yaw % (2 * Math.PI);
    return;
  }
  if (msg.type !== "act" || typeof msg.action !== "string") return;
  const { action: a, id: key2, item } = msg;
  if (a === "listen") {
    const q2 = key2 && !p.duel && points({ self: p, ...clock(w) }).find((v) => v.id === key2 && v.action === item);
    beginTalk(p, q2);
    return;
  }
  if (p.duel || a === "duel") return notice2(w, p, duelAct(w, p, msg, stop));
  if (p.zone === "arena" || a === "arena") {
    if (a === "arena") walks2.delete(p);
    return notice2(w, p, arenaAct(w, p, msg, context(w)));
  }
  if (a === "unblock") {
    p.block = false;
    return;
  }
  if (a === "block") {
    combatAct(w, p, a, context(w));
    return;
  }
  if (a === "mode" && key2 != null) {
    if (!["explore", "gather", "fight", "hunt"].includes(key2) || p.zone === "sea") return;
    const next = key2 === "fight" || key2 === "hunt" ? "fight" : "farm";
    if (next === "fight" && (indoors(p.zone) || p.zone === "settlement" || key2 === "hunt" && p.zone === "harbor")) return;
    if (p.mode === next) {
      p.activity = key2;
      if (key2 === "hunt" && !p.target) notice2(w, p, combatAct(w, p, "cycle", context(w)));
      return;
    }
  }
  if (w.time < p.actionAt && (a !== "mode" || key2 == null)) return;
  if (a !== "mode" || key2 == null) p.actionAt = w.time + 0.065;
  const toast = (msg2) => notice2(w, p, msg2);
  const ctx = context(w);
  const go = (zone, x, z) => relocate(w, p, zone, x, z);
  if (a === "iona") return toast(ionaAct(w, p, key2));
  if (a === "frontier") return toast((atelier(p.zone) ? atelierAct : frontierAct)(w, p, msg, ctx));
  if (a === "merch") {
    const before = shopSerial(p), result = merchandiseAct(p, msg, ctx);
    if (shopSerial(p) !== before) w.rewardCheckpoint = true;
    return toast(result);
  }
  if (a === "district") return toast(districtAct(p, msg, go));
  if (a === "fleet") return toast(fleetAct(p, msg));
  if (a === "homestead") return toast(homesteadAct(p, msg, ctx));
  if (a === "depth" || a === "reward") {
    if (w.time < (p.doorAt || 0)) return;
    return toast((a === "depth" ? depthAct : rewardAct)(w, p, msg, ctx, go));
  }
  if (a === "crew") return toast(crewAct(w, p, msg));
  if (a === "siege") return toast(siegeAct(w, p, msg));
  if (rideAct(p, msg, ctx, { stop, go, toast })) return;
  if (a === "settle") return toast(settlementAct(w, p, msg));
  if (a === "mode") {
    const { roll, attack } = p;
    stop(p);
    p.mode = p.mode === "fight" ? "farm" : "fight";
    if (key2) {
      p.roll = roll;
      p.attack = attack;
    }
    p.activity = key2 || (p.mode === "fight" ? "fight" : "explore");
    if (key2 === "hunt") toast(combatAct(w, p, "cycle", ctx));
    emit3(w, p, p.mode === "fight" ? "draw" : "sheathe");
    if (p.zone === "harbor") return enterHarborBattle(w, p, ctx, spawnDepth);
    if (isSafe(p) && p.mode === "fight") toast("Sanctuary \xB7 Weapons are peacebound here.");
    else if (!isSafe(p) && p.mode === "farm") toast("Keep moving. Enemies can still strike.");
    return;
  }
  if (a === "auto") {
    p.auto = !p.auto;
    toast("Auto-strike " + (p.auto ? "on" : "off"));
    return;
  }
  if (a === "pet" && ["Fox", "Husky", "Deer", ""].includes(item)) {
    p.companion = item;
    return;
  }
  if (raiding(p) && ["job", "talk", "enter", "market", "fish"].includes(a)) return toast("Return to Explore to visit the village.");
  if (a === "job" && jobs.includes(item) && p.zone === "harbor") {
    if (p.job !== item) {
      if (p.look) p.look.job = { Knight: 1, Mage: 0, Rogue: 2, Barbarian: 1, Ranger: 3, Rogue_Hooded: 2 }[item];
      p.job = item;
      p.maxHp = (item === "Knight" ? 140 : 100) + 6 * (p.level - 1);
      p.hp = p.maxHp;
      stop(p);
      initFighter(p);
      emit3(w, p, "quest");
      toast(labels[jobs.indexOf(item)] + " equipped.");
    }
    return;
  }
  if (a === "emote" && ["Wave", "Cheer", "Hello!", "Follow me", "Thank you!", "To the ferry!", "Help!"].includes(item)) {
    if (w.time < (p.gestureUntil || 0) - 1.2) return;
    p.gesture = item;
    p.gestureUntil = w.time + 2.6;
    emit3(w, p, "ui");
    return;
  }
  if (["lock", "attack", "heavy", "roll", "cycle", "reverse", ...spellActions, "bomb", "potion"].includes(a)) {
    toast(combatAct(w, p, a, ctx, msg.id));
    return;
  }
  if (w.time < (p.doorAt || 0)) return;
  if (["craft", "market", "seed"].includes(a)) {
    if (a === "market" && p.zone !== "market" && p.zone !== "harbor") return toast("Trade at Lumina Harbor.");
    toast(townAct(p, msg, ctx));
    emit3(w, p, a === "craft" ? "craft" : "ui");
    return;
  }
  const q = points({ self: p, ...ctx }).find((v) => v.action === a && (v.id === key2 || v.id === "inside" || a === "exit" || a === "ferry"));
  if (!q || dist4(p, q) > q.range + 0.2 && !(a === "talk" && inEarshot(p, q))) return toast("Move closer to interact.");
  if (a === "witness") return toast(witness(w, p, q, ctx));
  if (a === "bell") return toast(bellAct(w, p, q, ctx, go));
  if (a === "survey") return toast(surveyAct(w, p, msg, ctx));
  if (a === "enter") {
    relocate(w, p, key2, 0, atelier(key2) ? 1.9 : 2.6);
    progress(p, "enter", key2);
    emit3(w, p, "door");
    return;
  }
  if (a === "exit") {
    const room = atelier(p.zone);
    if (room) {
      relocate(w, p, room.port, room.door.x, room.door.z);
      p.yaw = 0;
      if (room.index >= 4) p.invuln = Math.max(p.invuln || 0, 1.5);
      emit3(w, p, "door");
      return;
    }
    const door = entrance(houses.find((h) => h.id === p.zone));
    relocate(w, p, "harbor", door.x, door.z + 0.7);
    p.yaw = 0;
    emit3(w, p, "door");
    return;
  }
  if (a === "rest") {
    p.hp = p.maxHp;
    emit3(w, p, "heal", { amount: 0 });
    return toast("You rest by the hearth. Health restored.");
  }
  if (a === "ferry") {
    if (zones[item]?.sailOnly) return toast("Use Free Sail to reach the northern ports.");
    if (!Object.hasOwn(zones, item) || item === p.zone || item === "arena" || item === "sea") return;
    stop(p);
    p.travel = { to: item, t: 0 };
    p.x = 0;
    p.z = 22;
    emit3(w, p, "horn");
    return;
  }
  if (!["talk", "plot", "gather", "fish", "decorate"].includes(a)) return;
  const response2 = townAct(p, msg, ctx);
  if (a === "talk" && item === "glass") w.rewardCheckpoint = true;
  toast(response2);
  emit3(w, p, a === "plot" ? item === "water" || item === "harvest" ? item : "plant" : a === "gather" ? "harvest" : a === "talk" ? "talk" : a === "fish" ? "fish" : "craft");
}
function tick(w, rawDt) {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return;
  let remaining = Math.min(0.1, rawDt);
  while (remaining > 1e-9) {
    const dt = Math.min(remaining, 0.05);
    advance3(w, dt);
    remaining -= dt;
  }
}
function advance3(w, dt) {
  w.time += dt;
  advanceHarbor(w, dt);
  const ctx = context(w);
  for (const p of w.players) {
    checkTalk(p, (s) => points({ self: p, ...ctx }).find((a) => a.action === s.action && a.id === s.id));
    tickTown(p, dt, ctx);
    tickSettlement(p, dt);
    tickRewards(w, p);
    if (p.zone === "arena" && (p.arena?.state !== "fight" || p.stun > 0)) {
      walks2.delete(p);
      p.dx = p.dz = 0;
      p.moving = false;
      continue;
    }
    if (p.hp <= 0) {
      if ((p.dead += dt) > 2.3) {
        const shrine = depthRespawn(p);
        if (shrine || castleLanding(p.zone)) {
          relocate(w, p, p.zone, shrine?.x ?? 0, shrine?.z ?? 18);
          p.mode = "fight";
          p.dead = 0;
          p.hp = p.maxHp;
          initFighter(p);
          p.invuln = 2;
          notice2(w, p, !shrine ? "Back at the south landing. Your castle progress is safe." : p.depth.lit ? "The wayshrine rekindled your flame." : "Back at the expedition entrance.");
          continue;
        }
        relocate(w, p, "harbor", 0, 5);
        p.mode = "farm";
        p.dead = 0;
        p.hp = p.maxHp;
        initFighter(p);
        notice2(w, p, "The ferry brought you home with your pack intact.");
      }
      continue;
    }
    if (p.travel) {
      if ((p.travel.t += dt) >= voyage) {
        const { to } = p.travel;
        relocate(w, p, to, 0, 18.5);
        p.mode = zones[to].rating && !outports[to] ? "fight" : "farm";
        progress(p, "sail", to);
        emit3(w, p, "travel");
        notice2(w, p, to === "harbor" ? "Welcome home." : to === "settlement" ? "Welcome to Willowstead." : outports[to] ? "Open Quests to meet the local guide. Switch to Fight beyond the line." : "Safe landing \xB7 Cross the glowing line to fight.");
      }
      continue;
    }
    p.walkDistance = 0;
    const walk = walks2.get(p);
    if (walk) {
      while (walk.steps.length && dist4(walk.steps[0], p) < 0.23) walk.steps.shift();
      const a = walk.steps[0];
      if (!a || w.time > walk.until) {
        walks2.delete(p);
        p.dx = p.dz = 0;
      } else {
        const size2 = dist4(a, p);
        p.walkDistance = size2;
        p.dx = (a.x - p.x) / size2;
        p.dz = (a.z - p.z) / size2;
        p.sprint = false;
        p.input = w.time;
      }
    }
    if (w.time - p.input > 0.52) {
      p.dx = p.dz = 0;
      p.block = false;
    }
    const active = Math.hypot(p.dx, p.dz) > 0.06 && !p.roll;
    p.moving = !!active;
    if (p.duel) {
      if (active && p.duel.state === "fight") {
        const speed = p.duel.naval ? 10 : p.block ? 3 : p.sprint ? 7.6 : 5.2;
        const step2 = Math.min(speed * dt, p.walkDistance || Infinity);
        move(w, p, p.dx * step2, p.dz * step2);
        if (!p.attack && !p.block) p.yaw = Math.atan2(p.dx, p.dz);
      }
      continue;
    }
    if (p.zone === "sea" && active) collectDrift(w, p, ctx);
    if (!rideStep(p, dt, ctx) && active) {
      const step2 = dt * (p.sprint ? 7.6 : 5.2) * (p.block ? 0.45 : 1);
      move(w, p, p.dx * step2, p.dz * step2);
      if (!p.attack && !p.block && !p.target) p.yaw = Math.atan2(p.dx, p.dz);
    }
    if (p.zone !== "arena" && isSafe(p) && !(p.zone === "sea" && p.startled > 0)) p.hp = Math.min(p.maxHp, p.hp + dt * 5);
    while (!p.arena && p.xp >= xpGoal(p)) {
      p.xp -= xpGoal(p);
      p.level++;
      p.maxHp += 6;
      p.hp = p.maxHp;
      emit3(w, p, "quest");
      notice2(w, p, "Level " + p.level + " \xB7 +6 maximum health");
    }
  }
  tickCombat(w, dt, ctx);
  tickDepths(w, dt, ctx);
  tickSiege(w, dt, ctx, siegeBlast);
  tickArena(w, dt, ctx);
  tickDuels(w, dt, stop);
}

// src/passages.js
var outerPorts = [
  ["harbor", "Honeybell Harbor", -13, 25],
  ["bloom", "Petal Isle", -38, 13],
  ["shoal", "Pearl Strand", 45, 12],
  ["mist", "Moonpine Isle", -8, -35],
  ["sun", "Sunspoke Cay", -100, -11],
  ["frost", "Snowbell Reach", -11, -122],
  ["willow", "Willowstead \xB7 Shared meadows", -56, 82]
].map(([id, port, x, z]) => ({ id, port, x, z, range: 3, action: "cross", name: "Dock \xB7 " + port }));

// backend/mount.mjs
import { realpathSync as realpathSync2, mkdirSync as mkdirSync2 } from "node:fs";
import { resolve as resolve4, sep as sep3 } from "node:path";

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// backend/web.mjs
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream";
import { createGzip } from "node:zlib";
import { realpath, stat } from "node:fs/promises";
import { resolve as resolve3, sep as sep2, extname } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// backend/store.mjs
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, realpathSync } from "node:fs";
import { join as join2, resolve as resolve2, sep } from "node:path";
import { fileURLToPath } from "node:url";
var root = fileURLToPath(new URL("../", import.meta.url));
var digest = (value) => createHash("sha256").update(value).digest("hex");
var identity = (issuer, subject) => digest(issuer + "\0" + subject);
var mailIssuer = "urn:lumina:mail:v1";
var guestLifetime = 90 * 86400;
var mailLifetime = 8 * 3600;
function openStore(directory = process.env.LUMINA_DATA_DIR || join2(root, ".lumina")) {
  const dist5 = resolve2(root, "dist");
  const inside2 = (path3) => path3 === dist5 || path3.startsWith(dist5 + sep);
  if (inside2(resolve2(directory))) throw Error("Keep LUMINA_DATA_DIR outside dist.");
  mkdirSync(directory, { recursive: true, mode: 448 });
  directory = realpathSync(directory);
  if (inside2(directory)) throw Error("Keep LUMINA_DATA_DIR outside dist.");
  const lock2 = new DatabaseSync(join2(directory, "accord.lock.sqlite"));
  let db;
  try {
    let atomic = function(f) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const value = f();
        db.exec("COMMIT");
        return value;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    };
    lock2.exec("PRAGMA busy_timeout=0; BEGIN EXCLUSIVE");
    db = new DatabaseSync(join2(directory, "accord.sqlite"));
    const app = db.prepare("PRAGMA application_id").get().application_id;
    if (app !== 1280658753 && (app !== 0 || db.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get()))
      throw Error("Not an Accord save database.");
    if (db.prepare("PRAGMA user_version").get().user_version > 1) throw Error("Newer save version.");
    db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      PRAGMA trusted_schema=OFF;
      BEGIN IMMEDIATE;
      PRAGMA application_id=0x4C554D41;
      CREATE TABLE IF NOT EXISTS heroes(
        id INTEGER PRIMARY KEY, owner TEXT NOT NULL UNIQUE CHECK(length(owner)=64),
        saved TEXT CHECK(json_valid(saved)), changed INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions(
        token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL,
        expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS expirations ON sessions(expires);
      CREATE TABLE IF NOT EXISTS voyage_before_v2 (
        id INTEGER PRIMARY KEY, saved TEXT NOT NULL, changed INTEGER NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO voyage_before_v2
        SELECT id,saved,changed FROM heroes WHERE saved IS NOT NULL
        AND COALESCE(json_extract(saved,'$.saveVersion'),1)=1;
      PRAGMA user_version=1;
      COMMIT;
    `);
    const sql = (q) => db.prepare(q);
    const qs = {
      save: sql("UPDATE heroes SET saved=?,changed=? WHERE id=?"),
      hero: sql("SELECT id,saved FROM heroes WHERE owner=?"),
      newHero: sql("INSERT INTO heroes(owner,saved,changed) VALUES(?,?,?) ON CONFLICT(owner) DO NOTHING"),
      session: sql("SELECT owner,expires FROM sessions WHERE token_hash=? AND kind=? AND expires>?"),
      create: sql("INSERT INTO sessions VALUES(?,?,?,?)"),
      extend: sql("UPDATE sessions SET expires=? WHERE token_hash=?"),
      expire: sql("DELETE FROM sessions WHERE expires<=?"),
      revoke: sql("DELETE FROM sessions WHERE token_hash=?"),
      use: sql("INSERT INTO nonces VALUES(?,?) ON CONFLICT(nonce) DO NOTHING"),
      clear: sql("DELETE FROM nonces WHERE expires<=?")
    };
    return {
      atomic,
      duelBoard: () => sql(`SELECT id, json_extract(saved,'$.name') AS name,
           json_extract(saved,'$.duelStats.sea') AS sea,
           json_extract(saved,'$.duelStats.land') AS land,
           json_extract(saved,'$.duelStats.sinks') AS sinks
         FROM heroes WHERE sea>0 OR land>0 OR sinks>0
         ORDER BY sea DESC,land DESC,sinks DESC,id LIMIT 10`).all(),
      session(token, kind) {
        return token && qs.session.get(digest(token), kind, Date.now());
      },
      createSession(kind, owner, seconds) {
        const token = randomBytes(32).toString("hex");
        qs.create.run(digest(token), owner || digest(randomBytes(32)), kind, Date.now() + 1e3 * seconds);
        return token;
      },
      extend(token) {
        qs.extend.run(Date.now() + guestLifetime * 1e3, digest(token));
      },
      revoke(token) {
        if (token) qs.revoke.run(digest(token));
      },
      consumeNonce(issuer, jti, expires) {
        return qs.use.run(identity(issuer, jti), expires).changes === 1;
      },
      reap() {
        qs.expire.run(Date.now());
        qs.clear.run(Date.now());
      },
      read(owner) {
        const row = qs.hero.get(owner);
        if (!row?.saved) return null;
        return { id: row.id, saved: JSON.parse(row.saved) };
      },
      preview(owner) {
        const record4 = qs.hero.get(owner);
        if (!record4?.saved) return null;
        const { name, job } = JSON.parse(record4.saved);
        return { name, job };
      },
      hero(owner) {
        qs.newHero.run(owner, null, Date.now());
        const row = qs.hero.get(owner);
        return { id: row.id, saved: JSON.parse(row.saved) };
      },
      importNew(owner, state2) {
        return qs.newHero.run(owner, JSON.stringify(state2), Date.now()).changes === 1;
      },
      save(id, state2) {
        if (qs.save.run(JSON.stringify(state2), Date.now(), id).changes !== 1) throw Error("Missing hero");
      },
      close() {
        db.close();
        lock2.close();
      }
    };
  } catch (e) {
    db?.close();
    lock2.close();
    throw e;
  }
}

// backend/web.mjs
var defaultDist = fileURLToPath2(new URL("../dist/", import.meta.url));
var mime = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json",
  svg: "image/svg+xml",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  webp: "image/webp",
  avif: "image/avif",
  bin: "application/octet-stream",
  hdr: "image/vnd.radiance",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  wasm: "application/wasm",
  ico: "image/x-icon",
  ktx2: "image/ktx2",
  webmanifest: "application/manifest+json"
};
function acceptsGzip(value = "") {
  for (const candidate of value.toLowerCase().split(",")) {
    const [coding, ...params] = candidate.trim().split(/\s*;\s*/);
    if (coding !== "gzip") continue;
    return !params.length || params.length === 1 && /^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(params[0]) && Number(params[0].slice(2)) > 0;
  }
  return false;
}
function response(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}
function cookie(req, name) {
  const found = (req.headers.cookie || "").split(";").map((c) => c.trim()).filter((c) => c.startsWith(name + "="));
  if (found.length !== 1) return;
  const value = found[0].slice(name.length + 1);
  if (/^[0-9a-f]{64}$/.test(value)) return value;
}
function routes(config, store, disconnect, size2, preview) {
  const { portal, origin, base, bridge, dist: dist5 = defaultDist } = config;
  const name = portal ? "vw_portal" : "lumina_accord";
  const kind = portal ? "mail" : "guest";
  const limits = /* @__PURE__ */ new Map();
  function allow(req) {
    const key2 = req.socket.remoteAddress;
    const now = Date.now(), entry = limits.get(key2);
    if (entry && entry.until > now) return ++entry.count <= 240;
    if (limits.size >= 4096) {
      for (const [k, v] of limits) if (v.until <= now) limits.delete(k);
      if (limits.size >= 4096) return false;
    }
    limits.set(key2, { until: now + 6e4, count: 1 });
    return true;
  }
  function pageOrigin(req) {
    if (origin) return origin;
    const allowed = ["localhost", "127.0.0.1", "[::1]"].map((h) => h + ":" + req.socket.localPort);
    return allowed.includes(req.headers.host) ? "http://" + req.headers.host : null;
  }
  function trusted(req) {
    const expected = pageOrigin(req);
    return expected && req.headers.origin === expected;
  }
  function setCookie(res, token, seconds) {
    res.setHeader("Set-Cookie", name + "=" + token + "; Max-Age=" + seconds + "; Path=" + base + "; HttpOnly; SameSite=Strict" + (origin ? "; Secure" : ""));
  }
  function guest(req, res) {
    let token = cookie(req, name);
    if (!store.session(token, kind)) token = store.createSession(kind, null, guestLifetime);
    else store.extend(token);
    setCookie(res, token, guestLifetime);
  }
  function user(req) {
    if (portal && req.headersDistinct["x-vesper-assertion"]) {
      const sub = portal.subject(req, store);
      if (!sub || sub.startsWith("mail:")) return null;
      return { owner: identity(portal.issuer, sub), expires: Date.now() + 15 * 60 * 1e3, mode: "portal" };
    }
    const session = store.session(cookie(req, name), kind);
    return session ? { ...session, mode: kind } : null;
  }
  function authenticate(req) {
    if (req.url !== base + "ws" || !trusted(req) || !allow(req)) return;
    return bridge ? bridge.authenticate(req) : user(req);
  }
  async function handle2(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    const page = pageOrigin(req);
    if (!page) return response(res, 403, { error: "Unrecognized host" });
    res.setHeader("Content-Security-Policy", [
      "default-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "img-src 'self' blob: data:",
      "media-src 'self' blob: data:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "worker-src 'self' blob:",
      "connect-src 'self' data: blob: " + page.replace(/^http/, "ws")
    ].join("; "));
    const path3 = req.url.split("?")[0];
    if (req.method === "GET" && base !== "/" && (path3 === "/" || path3 === base.slice(0, -1))) {
      res.writeHead(302, { Location: base });
      return res.end();
    }
    if (!path3.startsWith(base)) return response(res, 404, { error: "Unknown path" });
    const route2 = path3.slice(base.length);
    if (req.method === "POST" && !bridge) {
      if (!trusted(req) || !allow(req)) return response(res, 403, { error: "Request denied" });
      req.resume();
      if (route2 === "api/logout") {
        const token = cookie(req, name), current2 = store.session(token, kind);
        if (current2) {
          store.revoke(token);
          disconnect(current2.owner);
        }
        setCookie(res, "", 0);
        return response(res, 200, { ok: true });
      }
      if (portal && route2 === "api/portal") {
        const sub = portal.subject(req, store);
        if (!sub) return response(res, 401, { error: "A verified Portal identity is required" });
        if (sub.startsWith("mail:")) {
          const owner = identity(mailIssuer, sub);
          setCookie(res, store.createSession(kind, owner, mailLifetime), mailLifetime);
        }
        return response(res, 200, { ok: true, portal: true });
      }
      return response(res, 404, { error: "Unknown path" });
    }
    if (!["GET", "HEAD"].includes(req.method)) return response(res, 405, { error: "Method not allowed" });
    if (!bridge && route2 === "health") return response(res, 200, { ok: true, players: size2(), capacity: 16 });
    if (route2 === "api/me") {
      if (!allow(req)) return response(res, 429, { error: "Too many sessions" });
      if (bridge) {
        if (req.method !== "GET" || req.url !== base + "api/me") return response(res, 400, { error: "Invalid status request" });
        return response(res, 200, bridge.status(req, preview));
      }
      if (!portal && req.method === "GET") guest(req, res);
      const current2 = user(req);
      return response(res, 200, {
        portal: !!portal,
        signedIn: !!portal && !!current2,
        mode: current2?.mode || (portal ? "required" : "guest"),
        hero: current2 ? preview(current2.owner) : null
      });
    }
    let file;
    try {
      file = decodeURIComponent(route2 || "index.html");
    } catch {
      return response(res, 400, { error: "Invalid encoding" });
    }
    const ext = extname(file).slice(1).toLowerCase();
    if (!Object.hasOwn(mime, ext) || file.includes("\\") || /[\x00-\x1f]/.test(file) || file.split("/").some((s) => !s || s.startsWith("."))) return response(res, 404, { error: "Unknown asset" });
    let location, info;
    try {
      location = await realpath(resolve3(dist5, file));
      if (!location.startsWith(resolve3(dist5) + sep2)) throw Error("Outside asset root");
      info = await stat(location);
      if (!info.isFile()) throw Error("Not a regular file");
    } catch {
      return response(res, 404, { error: file === "index.html" ? "Build the client first with npm run build" : "Unknown asset" });
    }
    const text = info.size >= 1024 && ["js", "mjs", "json", "css", "html", "svg"].includes(ext);
    const gzip = text && acceptsGzip(req.headers["accept-encoding"]);
    if (text) res.setHeader("Vary", "Accept-Encoding");
    if (file === "index.html" && req.method === "GET" && !portal && !bridge) {
      if (!allow(req)) return response(res, 429, { error: "Too many sessions" });
      guest(req, res);
    } else if (ext !== "html") {
      const tag = '"' + info.size + "-" + Math.floor(info.mtimeMs) + (gzip ? "-gzip" : "") + '"';
      res.setHeader("ETag", tag);
      res.setHeader("Cache-Control", "no-cache");
      if (req.headers["if-none-match"] === tag) {
        res.writeHead(304);
        return res.end();
      }
    }
    if (gzip) res.setHeader("Content-Encoding", "gzip");
    else res.setHeader("Content-Length", info.size);
    res.writeHead(200, { "Content-Type": mime[ext] });
    if (req.method === "HEAD") return res.end();
    const source2 = createReadStream(location);
    const done = (err) => {
      if (err) res.destroy();
    };
    if (gzip) pipeline(source2, createGzip({ level: 4 }), res, done);
    else pipeline(source2, res, done);
  }
  return { handle: handle2, authenticate };
}

// backend/moderation.mjs
var harmful = [
  /f+[\W_]*u+[\W_]*c+[\W_]*k+/i,
  /s+[\W_]*h+[\W_]*i+[\W_]*t+/i,
  /b+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h+/i,
  /c+[\W_]*u+[\W_]*n+[\W_]*t+/i,
  /n+[\W_]*[i1!]+[\W_]*g+[\W_]*g?[\W_]*[ae3]+[\W_]*r?/i,
  /f+[\W_]*a+[\W_]*g+[\W_]*g?[\W_]*o?[\W_]*t+/i,
  /r+[\W_]*e+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+/i,
  /k+[\W_]*[i1!]+[\W_]*l+[\W_]*l+[\W_]*\s*(?:y+[\W_]*o+[\W_]*u+|u+|y+[\W_]*r+)/i,
  /(?:https?:\/\/|www\.|\.com\b|\.gg\b|discord|telegram|snapchat|instagram|\b@\w+)/i,
  /\b(?:address|phone number|where do you live|what school|send pics|send photos|meet me irl)\b/i,
  /\b(?:sex|porn|nudes|suicide|self harm)\b/i,
  /\b(?:idiot|moron|stupid|hate you|loser|dumbass)\b/i
];
var map = Object.freeze({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" });
function normalizeMessage(input) {
  return String(input || "").normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g, "").replace(/[013457@$!]/g, (c) => map[c] || c).replace(/(.)\1{3,}/gu, "$1$1").slice(0, 240);
}
function safeUsername(name) {
  const n = normalizeMessage(name).toLowerCase().replace(/[^a-z]/g, "");
  if (n.startsWith("admin") || n.startsWith("moderator") || n.startsWith("support") || n.startsWith("bvtech") || n.startsWith("signal")) return false;
  return n.length > 0 && !/f[v]+ck|sh[i1]t|n[i1]gg?[a4e3]r?|b[i1]tch/i.test(n) && !harmful.some((rx) => rx.test(n));
}

// backend/protocol.mjs
function entrant(msg, id) {
  const name = typeof msg.name === "string" ? msg.name.normalize("NFKC").trim().slice(0, 18) : "";
  return {
    name: /^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name) && safeUsername(name) ? name : "Traveler " + id,
    job: jobs.includes(msg.job) ? msg.job : "Knight"
  };
}
var onChart = (m) => Number.isFinite(m.x) && Number.isFinite(m.z) && m.x >= bounds.left && m.x <= bounds.right && m.z >= bounds.top && m.z <= bounds.bottom;
var bound = (v, min7, max7) => Math.min(max7, Math.max(min7, v));
function key(v) {
  return typeof v === "string" && v.length > 0 && v.length <= 64 && !/[\x00-\x1f<>]/.test(v) && !Object.hasOwn(Object.prototype, v) && v !== "prototype";
}
function intent(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return;
  if (m.type === "walk" && Number.isFinite(m.range) && onChart(m))
    return { type: "walk", x: m.x, z: m.z, range: bound(m.range, 0.3, 2) };
  if (m.type === "move") {
    const { dx, dz, yaw = 0 } = m;
    if (![dx, dz, yaw].every(Number.isFinite)) return;
    const len = Math.max(1, Math.hypot(dx, dz));
    return { type: "move", dx: dx / len, dz: dz / len, ...m.yaw !== void 0 ? { yaw: bound(yaw, -1e6, 1e6) } : {}, sprint: m.sprint === true };
  }
  if (m.type === "act" && key(m.action)) {
    const clean2 = { type: "act", action: m.action };
    if (m.id != null) {
      if (!key(m.id) && !(Number.isSafeInteger(m.id) && m.id >= 0 && m.id <= 2147483647)) return;
      clean2.id = m.id;
    }
    if (m.item === "") clean2.item = "";
    else if (m.item != null) {
      if (!key(m.item)) return;
      clean2.item = m.item;
    }
    if ((m.action === "duel" || m.action === "fish") && ("x" in m || "z" in m)) {
      if (!onChart(m)) return;
      clean2.x = m.x;
      clean2.z = m.z;
    }
    return clean2;
  }
}
function inView(e, p) {
  return (!e.to || e.to === p.id) && (!e.zone || e.zone === p.zone);
}

// backend/host.mjs
var STEP = 1 / 30;
var CAP = 16;
var wireNumber = (_, v) => typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1e3) / 1e3 : v;
function createHost(config, store) {
  const world = createWorld(), players = /* @__PURE__ */ new Map(), connections = /* @__PURE__ */ new Set();
  seedDuelBoard(world, store.duelBoard?.() || []);
  const ws = new import_websocket_server.default({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: {
      zlibDeflateOptions: { level: 1, memLevel: 5 },
      threshold: 1024,
      serverNoContextTakeover: true,
      clientNoContextTakeover: true,
      concurrencyLimit: 4
    }
  });
  const economic = /* @__PURE__ */ new Set(["merch", "settle", "district", "frontier", "fleet", "homestead", "market", "craft"]);
  const dirty = /* @__PURE__ */ new Set();
  let stopping = false, failed = false;
  function suspend(error) {
    if (failed) return;
    failed = true;
    console.error("Accord paused", error?.code || error?.name || "internal");
    for (const peer of connections) peer.socket.terminate();
  }
  function run(fn) {
    if (stopping || failed) return;
    try {
      return fn();
    } catch (error) {
      suspend(error);
    }
  }
  function savePlayer(p) {
    store.sync?.(p);
    store.save(p.id, persist(p));
    dirty.delete(p);
  }
  function exit2(peer, code = 1e3) {
    if (peer.closed) return;
    peer.closed = true;
    connections.delete(peer);
    const p = peer.player;
    if (p && players.get(peer.owner) === peer) {
      if (!failed) savePlayer(p);
      store.release?.(p.id);
      players.delete(peer.owner);
      leave(world, p.id);
      if (!players.size) drain(world);
    }
    if (peer.socket.readyState === import_websocket.default.OPEN) {
      if (config.bridge && [4001, 4003, 4010].includes(code))
        peer.socket.send(JSON.stringify({ type: code === 4010 ? "expired" : "replaced" }));
      peer.socket.close(code);
    }
  }
  function disconnect(owner) {
    run(() => {
      for (const peer of connections) if (peer.owner === owner) exit2(peer, 4003);
    });
  }
  const web = routes(config, store, disconnect, () => players.size, (owner, key2) => {
    const peer = players.get(owner);
    if (key2) {
      const p2 = peer?.key === key2 ? peer.player : store.read(key2)?.saved;
      return p2 ? { name: p2.name, job: p2.job, level: p2.level } : null;
    }
    const p = peer?.player;
    return p ? { name: p.name, job: p.job } : store.preview(owner);
  });
  function upgrade(req, socket, head) {
    socket.on("error", () => socket.destroy());
    let session;
    try {
      session = !stopping && !failed && web.authenticate(req);
    } catch {
      session = null;
    }
    if (!session || ws.clients.size >= 48) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    ws.handleUpgrade(req, socket, head, (connection) => {
      const peer = { ...session, socket: connection, player: null, closed: false, alive: true };
      connections.add(peer);
      let frames = 0, acts = 0, windowStart = Date.now();
      const deadline = setTimeout(() => run(() => exit2(peer, 4008)), 1e4);
      connection.on("close", () => {
        clearTimeout(deadline);
        run(() => exit2(peer));
      });
      connection.on("error", () => connection.terminate());
      connection.on("pong", () => {
        peer.alive = true;
      });
      connection.on("message", (data2, binary) => run(() => {
        if (peer.closed) return;
        const now = Date.now();
        if (now >= peer.expires) return exit2(peer, 4010);
        if (binary) return exit2(peer, 1003);
        if (now - windowStart >= 1e3) {
          frames = acts = 0;
          windowStart = now;
        }
        if (++frames > 180) return exit2(peer, 1008);
        let msg;
        try {
          msg = JSON.parse(data2.toString());
        } catch {
          return exit2(peer, 1007);
        }
        if (!peer.player) {
          if (msg?.type !== "join" || !config.bridge && msg.age18 !== true) return exit2(peer, 1008);
          const old = players.get(peer.owner);
          if (!old && players.size >= CAP) return exit2(peer, 4016);
          const selected = config.bridge?.select(peer, msg);
          if (config.bridge && !selected) return exit2(peer, 4004);
          if (selected?.claim && !selected.claim()) return exit2(peer, 4016);
          if (old) exit2(old, 4001);
          clearTimeout(deadline);
          peer.key = selected?.key ?? peer.owner;
          let imported = null;
          if (selected && !selected.claim && !store.read(peer.key)) {
            try {
              imported = selected.load();
            } catch {
              return exit2(peer, 4011);
            }
            if (!imported) return exit2(peer, 4011);
          }
          try {
            store.atomic(() => {
              if (imported) store.importNew(peer.key, imported);
              const { id, saved: saved2 } = store.hero(peer.key);
              if (selected && !saved2) throw Error("Incomplete imported slot");
              peer.player = join(world, id, saved2, entrant(msg, id));
              if (selected?.siblings) shareCatalog(peer.player, selected.siblings());
              store.save(id, persist(peer.player));
            });
          } catch {
            if (peer.player) {
              leave(world, peer.player.id);
              store.release?.(peer.player.id);
              peer.player = null;
            }
            return exit2(peer, 4011);
          }
          players.set(peer.owner, peer);
          return;
        }
        const input = intent(msg);
        if (!input || input.type === "act" && ++acts > 24) return;
        const prior = peer.player.actionAt;
        command(world, peer.player.id, input);
        if (input.type === "act" && economic.has(input.action) && peer.player.actionAt !== prior)
          dirty.add(peer.player);
      }));
    });
  }
  function broadcast() {
    const events = drain(world);
    for (const peer of players.values()) {
      const p = peer.player, s = peer.socket;
      if (s.readyState !== import_websocket.default.OPEN) continue;
      if (s.bufferedAmount > 512 * 1024) {
        exit2(peer, 1013);
        continue;
      }
      const state2 = snapshot(world, p.id);
      state2.online += config.away?.() || 0;
      const message = { type: "state", state: state2, events: events.filter((e) => inView(e, p) && estateAudience(world, p, e)) };
      s.send(JSON.stringify(message, wireNumber));
    }
  }
  let last = performance.now(), debt = 0, counter = 0;
  function advance4() {
    const now = performance.now();
    debt += Math.max(0, Math.min(0.05, (now - last) / 1e3));
    last = now;
    if (!players.size) {
      advanceSiege(world, debt);
      advanceHarbor(world, debt);
      debt = 0;
      return;
    }
    let send = false;
    while (debt >= STEP) {
      debt -= STEP;
      tick(world, STEP);
      if (++counter % 2 === 0) send = true;
    }
    if (world.duelCheckpoint || world.rewardCheckpoint) {
      checkpoint();
      delete world.duelCheckpoint;
      delete world.rewardCheckpoint;
    }
    if (send && dirty.size) store.atomic(() => {
      for (const p of dirty) savePlayer(p);
    });
    if (send) broadcast();
  }
  function checkpoint() {
    if (!players.size) return;
    store.atomic(() => {
      for (const { player: p } of players.values()) savePlayer(p);
    });
  }
  function heartbeat() {
    for (const peer of players.values()) {
      if (Date.now() >= peer.expires) {
        exit2(peer, 4010);
        continue;
      }
      if (!peer.alive) {
        peer.socket.terminate();
        continue;
      }
      peer.alive = false;
      peer.socket.ping();
    }
  }
  const schedule = (fn, ms) => setInterval(() => run(fn), ms).unref();
  const timers2 = [
    schedule(advance4, 16),
    schedule(checkpoint, 5e3),
    schedule(() => {
      if (store.sync) for (const { player } of players.values()) store.sync(player);
    }, 1e3),
    schedule(heartbeat, 1e4),
    schedule(() => store.reap(), 6e4)
  ];
  function stop2() {
    if (stopping) return;
    stopping = true;
    timers2.forEach(clearInterval);
    try {
      if (!failed) checkpoint();
    } finally {
      for (const client of ws.clients) client.terminate();
      ws.close();
      store.close();
    }
  }
  async function handle2(req, res) {
    try {
      if (failed || stopping) throw Error("Service paused");
      await web.handle(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(503, { "Cache-Control": "no-store" });
      res.end();
    }
  }
  return {
    handle: handle2,
    upgrade,
    disconnect,
    stop: stop2,
    size: () => players.size,
    has: (owner) => players.has(owner),
    healthy: () => !failed && !stopping
  };
}

// backend/mount.mjs
var positive = (n) => Number.isSafeInteger(n) && n > 0;
var signedOut = { portal: true, signedIn: false, mode: "required", slot: null, slots: Array(6).fill(null), hero: null };
var saveKey = (owner, id) => identity("lumina:accord:legacy-slot:v1", owner + "/" + id);
var binding = (key2) => identity("lumina:accord:preview:v1", key2).slice(0, 32);
function mountAccord({
  base = "/arcade/lumina/accord/",
  dist: dist5,
  dataDir,
  origin = process.env.PUBLIC_ORIGIN || "",
  authenticate,
  characterIds,
  loadCharacter,
  readLots = () => [],
  flushCharacter,
  unified,
  away
}) {
  if (!dist5 || !dataDir || !/^\/(?:[\w-]+\/)+$/.test(base) || ![authenticate, characterIds, loadCharacter, readLots].every((fn) => typeof fn === "function"))
    throw Error("Missing Accord mount configuration.");
  if (origin && (!origin.startsWith("https://") || new URL(origin).origin !== origin))
    throw Error("Invalid public origin.");
  dist5 = realpathSync2(dist5);
  const inside2 = (dir) => dir === dist5 || dir.startsWith(dist5 + sep3);
  if (inside2(resolve4(dataDir))) throw Error("Accord data belongs outside public files.");
  mkdirSync2(dataDir, { recursive: true, mode: 448 });
  dataDir = realpathSync2(dataDir);
  if (inside2(dataDir)) throw Error("Accord data belongs outside public files.");
  function roster(owner) {
    const ids = characterIds(owner);
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 6 || ids[0] !== owner || !ids.every(positive) || new Set(ids).size !== ids.length) throw Error("Invalid roster");
    return ids;
  }
  function session(req) {
    const current2 = authenticate(req);
    if (!current2 || !positive(current2.accountId) || !positive(current2.id) || !Number.isSafeInteger(current2.expires) || current2.expires <= Date.now()) return null;
    return {
      owner: current2.accountId,
      active: current2.id,
      valid: current2.valid,
      mode: current2.mode === "mail" ? "mail" : "portal",
      expires: Math.min(current2.expires, Date.now() + 15 * 60 * 1e3)
    };
  }
  function read(id) {
    const row = loadCharacter(id);
    if (!row || row.id !== id) throw Error("Missing character");
    return row;
  }
  const bridge = {
    authenticate: session,
    status(req, preview) {
      const current2 = session(req);
      if (!current2) return signedOut;
      const { owner, active, mode } = current2;
      const ids = roster(owner), slot = ids.indexOf(active) + 1;
      if (!slot) return signedOut;
      const slots2 = Array(6).fill(null);
      for (const [i, id] of ids.entries()) {
        const key2 = saveKey(owner, id);
        const profile2 = preview(owner, unified ? id : key2) ?? profileOf(read(id));
        slots2[i] = { ...profile2, binding: binding(key2) };
      }
      return { portal: true, signedIn: true, mode, slot, slots: slots2, hero: slots2[slot - 1] };
    },
    select({ owner, active, valid: valid2 }, msg) {
      const ids = roster(owner);
      if (!ids.includes(active)) return;
      const slot = Object.hasOwn(msg, "slot") ? msg.slot : ids.indexOf(active) + 1;
      if (!Number.isInteger(slot) || slot < 1 || slot > ids.length) return;
      const id = ids[slot - 1], key2 = saveKey(owner, id);
      if (Object.hasOwn(msg, "binding") && msg.binding !== binding(key2)) return;
      if (unified) {
        if (active !== id || !valid2?.()) return;
        return {
          key: id,
          claim: () => flushCharacter(owner),
          siblings: () => roster(owner).filter((other2) => other2 !== id).map((other2) => read(other2).atlas?.harbor).filter(Boolean)
        };
      }
      return { key: key2, load() {
        flushCharacter?.(id);
        const row = read(id);
        const lots = readLots(id);
        if (!Array.isArray(lots)) throw Error("Incomplete district data");
        return convert(row, lots.filter((q) => q?.owner === id));
      } };
    }
  };
  const db = unified || openStore(dataDir);
  try {
    return createHost({ base, dist: dist5, origin, bridge, away }, db);
  } catch (err) {
    db.close();
    throw err;
  }
}
export {
  convert,
  mountAccord,
  outerPorts,
  toHarbor,
  toShores
};
