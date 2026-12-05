/**
 * auth.js
 * -----------------------------------------------------------------------
 * HCM Lite — Authentication & Access Guard Module
 * -----------------------------------------------------------------------
 * Responsibilities:
 *  - Check active session on page load.
 *  - Enforce role-based page protection (Admin vs Employee).
 *  - Handle user login validation and session creation.
 *  - Provide easy helpers for checking who is currently logged in.
 * -----------------------------------------------------------------------
 */

(function (global) {
  'use strict';

  const Auth = {
    /**
     * Get the current active session data from Storage.
     * @returns {Object|null}
     */
    getSession() {
      if (typeof Storage === 'undefined') return null;
      return Storage.session.get();
    },

    /**
     * Check if a user is currently logged in.
     * @returns {boolean}
     */
    isLoggedIn() {
      const session = this.getSession();
      return session !== null && session !== undefined && Boolean(session.userId);
    },

    /**
     * Get the current logged-in user's full record from hcm_users.
     * @returns {Object|null}
     */
    getCurrentUser() {
      const session = this.getSession();
      if (!session || !session.userId) return null;
      return Storage.users.getById(session.userId);
    },

    /**
     * Guard function for Admin pages. Redirects to login or employee dashboard if unauthorized.
     */
    requireAdmin() {
      const company = Storage.company.get();
      if (!company) {
        window.location.href = 'index.html';
        return;
      }

      const session = this.getSession();
      if (!session || !session.userId) {
        window.location.href = 'index.html';
        return;
      }

      if (session.role !== 'admin') {
        window.location.href = 'employee.html';
        return;
      }
    },

    /**
     * Guard function for Employee pages. Redirects to login or admin dashboard if unauthorized.
     */
    requireEmployee() {
      const company = Storage.company.get();
      if (!company) {
        window.location.href = 'index.html';
        return;
      }

      const session = this.getSession();
      if (!session || !session.userId) {
        window.location.href = 'index.html';
        return;
      }

      if (session.role === 'admin') {
        window.location.href = 'admin.html';
        return;
      }
    },

    /**
     * Guard for Login / Setup page. If already logged in, redirects to respective dashboard.
     */
    redirectIfAuthenticated() {
      const company = Storage.company.get();
      const session = this.getSession();

      if (company && session && session.userId) {
        if (session.role === 'admin') {
          window.location.href = 'admin.html';
        } else {
          window.location.href = 'employee.html';
        }
      }
    },

    /**
     * Terminate the current session and redirect to login.
     */
    logout() {
      Storage.session.clear();
      window.location.href = 'index.html';
    }
  };

  global.Auth = Auth;
})(window);