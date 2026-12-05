/**
 * attendance.js
 * -----------------------------------------------------------------------
 * HCM Lite — Attendance Business Logic Module
 * -----------------------------------------------------------------------
 * Responsibilities:
 *  - Determine if a check-in is "present" or "late" based on company settings.
 *  - Calculate working hours between check-in and check-out.
 *  - Enforce half-day rule (under 5 hours of work).
 *  - Provide attendance summary metrics.
 * -----------------------------------------------------------------------
 */

(function (global) {
  'use strict';

  const AttendanceManager = {
    /**
     * Convert "HH:MM" time string to total minutes from midnight.
     * @param {string} hhmm 
     * @returns {number|null}
     */
    timeToMinutes(hhmm) {
      if (!hhmm || typeof hhmm !== 'string') return null;
      const parts = hhmm.split(':');
      if (parts.length < 2) return null;
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (isNaN(h) || isNaN(m)) return null;
      return h * 60 + m;
    },

    /**
     * Determine check-in status (present or late) based on company rules.
     * Rule: Late if check-in is after office start time + grace minutes[cite: 11].
     * @param {string} checkInTime - Format "HH:MM"
     * @param {string} startTime - Format "HH:MM" (e.g. "09:00")
     * @param {number} graceMinutes - e.g. 15
     * @returns {string} 'present' or 'late'
     */
    evaluateCheckInStatus(checkInTime, startTime, graceMinutes) {
      const checkInMins = this.timeToMinutes(checkInTime);
      const startMins = this.timeToMinutes(startTime);

      if (checkInMins === null || startMins === null) return 'present';

      const cutoffMins = startMins + (Number(graceMinutes) || 0);
      return checkInMins > cutoffMins ? 'late' : 'present';
    },

    /**
     * Calculate total hours worked between check-in and check-out.
     * @param {string} checkIn 
     * @param {string} checkOut 
     * @returns {number|null} Hours as a float (e.g. 7.5)
     */
    calculateHours(checkIn, checkOut) {
      const inMins = this.timeToMinutes(checkIn);
      const outMins = this.timeToMinutes(checkOut);

      if (inMins === null || outMins === null || outMins <= inMins) return 0;
      const diffMins = outMins - inMins;
      return Number((diffMins / 60).toFixed(2));
    },

    /**
     * Determine final attendance status upon check-out.
     * Rule: Under 5 hours = half day[cite: 11].
     * @param {Object} record - Attendance record object
     * @param {number} halfDayThresholdHours - Default 5 hours[cite: 11]
     * @returns {string} 'present', 'late', or 'half-day'
     */
    evaluateFinalStatus(record, halfDayThresholdHours = 5) {
      const hours = this.calculateHours(record.checkIn, record.checkOut);
      if (hours < halfDayThresholdHours) {
        return 'half-day';
      }
      return record.status === 'late' ? 'late' : 'present';
    }
  };

  global.AttendanceManager = AttendanceManager;
})(window);