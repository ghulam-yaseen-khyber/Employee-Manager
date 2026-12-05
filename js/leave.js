/**
 * leave.js
 * -----------------------------------------------------------------------
 * HCM Lite — Leave Validation & Calculation Business Logic Module
 * -----------------------------------------------------------------------
 * Responsibilities:
 *  - Calculate inclusive working days (skipping weekends - Saturday/Sunday).
 *  - Validate leave business rules (date sequence, overlaps, yearly quota)[cite: 11].
 * -----------------------------------------------------------------------
 */

(function (global) {
  'use strict';

  const LeaveManager = {
    /**
     * Calculate working days between start date and end date (inclusive, skipping weekends).
     * @param {string} startDateStr - YYYY-MM-DD
     * @param {string} endDateStr - YYYY-MM-DD
     * @returns {number} Number of working days
     */
    calculateWorkingDays(startDateStr, endDateStr) {
      if (!startDateStr || !endDateStr) return 0;
      const start = new Date(startDateStr + 'T00:00:00');
      const end = new Date(endDateStr + 'T00:00:00');

      if (end < start) return 0;

      let workingDays = 0;
      let curr = new Date(start);

      while (curr <= end) {
        const dayOfWeek = curr.getDay();
        // 0 = Sunday, 6 = Saturday (Skip weekends)
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          workingDays++;
        }
        curr.setDate(curr.getDate() + 1);
      }

      return workingDays;
    },

    /**
     * Validate leave application against business rules[cite: 11].
     * @param {Object} payload - { userId, leaveType, startDate, endDate }
     * @returns {Object} { isValid: boolean, message: string }
     */
    validateLeaveRequest(payload) {
      const { userId, leaveType, startDate, endDate } = payload;

      if (!startDate || !endDate) {
        return { isValid: false, message: "Start date and end date are required." };
      }

      if (endDate < startDate) {
        return { isValid: false, message: "End date must be on or after start date[cite: 11]." };
      }

      const existingLeaves = Storage.leaves.find(l => l.userId === userId && l.status !== 'rejected');
      
      // Check overlap rule[cite: 11]
      for (const leave of existingLeaves) {
        if (startDate <= leave.endDate && endDate >= leave.startDate) {
          return { isValid: false, message: "Selected dates overlap with an existing leave request[cite: 11]." };
        }
      }

      // Check quota rule for deducting leave types[cite: 11]
      const deductTypes = ['annual', 'sick', 'other'];
      if (deductTypes.includes(leaveType)) {
        const user = Storage.users.getById(userId);
        const company = Storage.company.get() || {};
        const quota = user && user.leaveQuota != null ? Number(user.leaveQuota) : (Number(company.leaveQuota) || 15);

        const approvedLeaves = Storage.leaves.find(l => l.userId === userId && l.status === 'approved' && deductTypes.includes(l.leaveType));
        const usedDays = approvedLeaves.reduce((sum, l) => sum + (Number(l.totalDays) || this.calculateWorkingDays(l.startDate, l.endDate)), 0);
        
        const requestedDays = this.calculateWorkingDays(startDate, endDate);
        const remaining = quota - usedDays;

        if (requestedDays > remaining) {
          return { isValid: false, message: `Insufficient leave quota. You have ${remaining} day(s) remaining[cite: 11].` };
        }
      }

      return { isValid: true, message: "Validation passed successfully." };
    }
  };

  global.LeaveManager = LeaveManager;
})(window);