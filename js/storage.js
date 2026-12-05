/**
 * storage.js
 * -----------------------------------------------------------------------
 * HCM Lite — Local Storage Data Layer
 * -----------------------------------------------------------------------
 * This module centralizes all read/write access to the browser's
 * localStorage. No backend/server is used — localStorage acts as the
 * single source of truth for the application's data.
 *
 * Storage Keys:
 *  - hcm_company    -> Company profile / settings (single object)
 *  - hcm_users      -> Employees / user accounts (array of objects)
 *  - hcm_attendance -> Attendance records (array of objects)
 *  - hcm_leaves     -> Leave requests (array of objects)
 *  - hcm_session    -> Current logged-in session (single object or null)
 *
 * Usage:
 *   Include this file before any other app script:
 *     <script src="js/storage.js"></script>
 *
 *   Then use the global `Storage` object, e.g.:
 *     Storage.users.getAll();
 *     Storage.users.add({ id: '1', name: 'Jane Doe' });
 *     Storage.session.set({ userId: '1', role: 'admin' });
 * -----------------------------------------------------------------------
 */

(function (global) {
  'use strict';

  /** ---------------------------------------------------------------------
   * Storage Keys
   * ------------------------------------------------------------------- */
  const KEYS = Object.freeze({
    COMPANY: 'hcm_company',
    USERS: 'hcm_users',
    ATTENDANCE: 'hcm_attendance',
    LEAVES: 'hcm_leaves',
    SESSION: 'hcm_session',
  });

  /** ---------------------------------------------------------------------
   * Low-level generic helpers
   * ------------------------------------------------------------------- */

  /**
   * Check whether localStorage is available in the current environment.
   * @returns {boolean}
   */
  function isAvailable() {
    try {
      const testKey = '__hcm_storage_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      console.error('[HCM Storage] localStorage is not available:', err);
      return false;
    }
  }

  /**
   * Read and parse a JSON value from localStorage.
   * @param {string} key - Storage key.
   * @param {*} fallback - Value to return if key is missing or invalid.
   * @returns {*}
   */
  function readRaw(key, fallback) {
    if (!isAvailable()) return fallback;

    const raw = window.localStorage.getItem(key);
    if (raw === null || raw === undefined) {
      return fallback;
    }

    try {
      return JSON.parse(raw);
    } catch (err) {
      console.error(`[HCM Storage] Failed to parse data for key "${key}":`, err);
      return fallback;
    }
  }

  /**
   * Serialize and write a value to localStorage.
   * @param {string} key - Storage key.
   * @param {*} value - Value to store (will be JSON.stringify-ed).
   * @returns {boolean} - Whether the write succeeded.
   */
  function writeRaw(key, value) {
    if (!isAvailable()) return false;

    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error(`[HCM Storage] Failed to write data for key "${key}":`, err);
      return false;
    }
  }

  /**
   * Remove a key entirely from localStorage.
   * @param {string} key - Storage key.
   */
  function removeRaw(key) {
    if (!isAvailable()) return;
    window.localStorage.removeItem(key);
  }

  /** ---------------------------------------------------------------------
   * Generic ID generator (used when records need a unique identifier)
   * ------------------------------------------------------------------- */
  function generateId(prefix = 'id') {
    const random = Math.random().toString(36).slice(2, 10);
    const timestamp = Date.now().toString(36);
    return `${prefix}_${timestamp}_${random}`;
  }

  /** ---------------------------------------------------------------------
   * Factory: Collection store (for array-based data: users, attendance, leaves)
   * ------------------------------------------------------------------- */
  function createCollectionStore(key, idField = 'id') {
    return {
      /**
       * Get all records in the collection.
       * @returns {Array<Object>}
       */
      getAll() {
        const data = readRaw(key, []);
        return Array.isArray(data) ? data : [];
      },

      /**
       * Replace the entire collection with a new array.
       * @param {Array<Object>} records
       * @returns {boolean}
       */
      setAll(records) {
        if (!Array.isArray(records)) {
          console.error(`[HCM Storage] setAll for "${key}" expects an array.`);
          return false;
        }
        return writeRaw(key, records);
      },

      /**
       * Find a single record by its id field.
       * @param {string|number} id
       * @returns {Object|undefined}
       */
      getById(id) {
        return this.getAll().find((item) => item[idField] === id);
      },

      /**
       * Find records matching a predicate function.
       * @param {function(Object): boolean} predicate
       * @returns {Array<Object>}
       */
      find(predicate) {
        return this.getAll().filter(predicate);
      },

      /**
       * Add a new record. Auto-generates an id if not provided.
       * @param {Object} record
       * @returns {Object} The record that was stored (with id assigned).
       */
      add(record) {
        const records = this.getAll();
        const newRecord = {
          [idField]: record[idField] || generateId(key),
          ...record,
        };
        records.push(newRecord);
        writeRaw(key, records);
        return newRecord;
      },

      /**
       * Update an existing record by id, merging in the given changes.
       * @param {string|number} id
       * @param {Object} changes
       * @returns {Object|null} The updated record, or null if not found.
       */
      update(id, changes) {
        const records = this.getAll();
        const index = records.findIndex((item) => item[idField] === id);
        if (index === -1) {
          console.warn(`[HCM Storage] Cannot update: record "${id}" not found in "${key}".`);
          return null;
        }
        records[index] = { ...records[index], ...changes };
        writeRaw(key, records);
        return records[index];
      },

      /**
       * Remove a record by id.
       * @param {string|number} id
       * @returns {boolean} Whether a record was removed.
       */
      remove(id) {
        const records = this.getAll();
        const filtered = records.filter((item) => item[idField] !== id);
        const removed = filtered.length !== records.length;
        if (removed) {
          writeRaw(key, filtered);
        }
        return removed;
      },

      /**
       * Remove all records in this collection.
       */
      clear() {
        writeRaw(key, []);
      },
    };
  }

  /** ---------------------------------------------------------------------
   * Factory: Single-object store (for company settings & session)
   * ------------------------------------------------------------------- */
  function createObjectStore(key, defaultValue = null) {
    return {
      /**
       * Get the stored object, or the default value if none exists.
       * @returns {Object|null}
       */
      get() {
        return readRaw(key, defaultValue);
      },

      /**
       * Overwrite the stored object entirely.
       * @param {Object} value
       * @returns {boolean}
       */
      set(value) {
        return writeRaw(key, value);
      },

      /**
       * Shallow-merge changes into the existing stored object.
       * @param {Object} changes
       * @returns {Object} The resulting merged object.
       */
      update(changes) {
        const current = this.get() || {};
        const merged = { ...current, ...changes };
        writeRaw(key, merged);
        return merged;
      },

      /**
       * Check whether a value currently exists for this key.
       * @returns {boolean}
       */
      exists() {
        return this.get() !== null && this.get() !== undefined;
      },

      /**
       * Remove the stored value entirely.
       */
      clear() {
        removeRaw(key);
      },
    };
  }

  /** ---------------------------------------------------------------------
   * Public API
   * ------------------------------------------------------------------- */
  const Storage = {
    KEYS,
    isAvailable,
    generateId,

    // hcm_company — single object (company profile/settings)
    company: createObjectStore(KEYS.COMPANY, null),

    // hcm_users — collection (employees / user accounts)
    users: createCollectionStore(KEYS.USERS, 'id'),

    // hcm_attendance — collection (attendance records)
    attendance: createCollectionStore(KEYS.ATTENDANCE, 'id'),

    // hcm_leaves — collection (leave requests)
    leaves: createCollectionStore(KEYS.LEAVES, 'id'),

    // hcm_session — single object (current logged-in session)
    session: createObjectStore(KEYS.SESSION, null),

    /**
     * Wipe ALL HCM Lite data from localStorage (company, users, attendance,
     * leaves, and session). Useful for a "reset app" feature.
     */
    resetAll() {
      Object.values(KEYS).forEach((key) => removeRaw(key));
    },

    /**
     * Export all HCM Lite data as a single plain object (e.g. for backup
     * or download as JSON file).
     * @returns {Object}
     */
    exportAll() {
      return {
        company: this.company.get(),
        users: this.users.getAll(),
        attendance: this.attendance.getAll(),
        leaves: this.leaves.getAll(),
        session: this.session.get(),
      };
    },

    /**
     * Import a previously exported data object, overwriting current data.
     * @param {Object} data
     * @param {Object} [data.company]
     * @param {Array}  [data.users]
     * @param {Array}  [data.attendance]
     * @param {Array}  [data.leaves]
     * @param {Object} [data.session]
     */
    importAll(data = {}) {
      if (data.company !== undefined) this.company.set(data.company);
      if (Array.isArray(data.users)) this.users.setAll(data.users);
      if (Array.isArray(data.attendance)) this.attendance.setAll(data.attendance);
      if (Array.isArray(data.leaves)) this.leaves.setAll(data.leaves);
      if (data.session !== undefined) this.session.set(data.session);
    },
  };

  /** ---------------------------------------------------------------------
   * Expose globally
   * ------------------------------------------------------------------- */
  global.Storage = Storage;
})(window);
