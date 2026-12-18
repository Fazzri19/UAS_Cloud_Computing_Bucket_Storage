/*
 * storage.js  -  Lapisan penyimpanan ("backend" simulasi Bucket Storage)
 *
 * Data disimpan di IndexedDB milik browser, terdiri dari 4 object store:
 *   buckets : { id: <nama-bucket>, created }
 *   folders : { id: "<bucket>::<path>", bucket, path }
 *   files   : { id, bucket, folder, name, size, type, modified, blob | url }
 *   meta    : { key, value }   (penanda data awal sudah dimasukkan)
 *
 * Jika IndexedDB tidak tersedia (mis. mode private tertentu), data
 * otomatis disimpan di memori saja supaya aplikasi tetap berjalan.
 */
(function (global) {
  'use strict';

  var DB_NAME = 'bucket-storage-db';
  var DB_VERSION = 1;
  var STORES = ['buckets', 'folders', 'files', 'meta'];

  var db = null;
  var memory = { buckets: {}, folders: {}, files: {}, meta: {} };

  function keyOf(store, obj) { return store === 'meta' ? obj.key : obj.id; }

  function open() {
    return new Promise(function (resolve) {
      if (!global.indexedDB) { resolve(null); return; }
      var req;
      try { req = global.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        var d = req.result;
        STORES.forEach(function (n) {
          if (!d.objectStoreNames.contains(n)) {
            d.createObjectStore(n, { keyPath: n === 'meta' ? 'key' : 'id' });
          }
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }

  function tx(store, mode) { return db.transaction(store, mode).objectStore(store); }

  function wrap(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  var Store = {
    persistent: false,

    init: function () {
      return open().then(function (d) {
        db = d;
        Store.persistent = !!d;
      });
    },

    getAll: function (store) {
      if (!db) return Promise.resolve(Object.keys(memory[store]).map(function (k) { return memory[store][k]; }));
      return wrap(tx(store, 'readonly').getAll());
    },

    get: function (store, key) {
      if (!db) return Promise.resolve(memory[store][key]);
      return wrap(tx(store, 'readonly').get(key));
    },

    put: function (store, obj) {
      if (!db) { memory[store][keyOf(store, obj)] = obj; return Promise.resolve(obj); }
      return wrap(tx(store, 'readwrite').put(obj));
    },

    remove: function (store, key) {
      if (!db) { delete memory[store][key]; return Promise.resolve(); }
      return wrap(tx(store, 'readwrite').delete(key));
    },

    clearAll: function () {
      if (!db) {
        memory = { buckets: {}, folders: {}, files: {}, meta: {} };
        return Promise.resolve();
      }
      return Promise.all(STORES.map(function (n) { return wrap(tx(n, 'readwrite').clear()); }));
    }
  };

  global.Store = Store;
})(window);
