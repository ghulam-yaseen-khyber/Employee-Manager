/**
 * helper.js
 * -----------------------------------------------------------------------
 * HCM Lite — Smart Helper (AI-style Assistant) Module
 * -----------------------------------------------------------------------
 * Responsibilities:
 *  - Answer questions based on real data from localStorage.
 *  - Distinguish between Admin and Employee roles and data scopes.
 *  - Match keywords to generate accurate metrics[cite: 11].
 * -----------------------------------------------------------------------
 */

(function (global) {
  'use strict';

  const SmartHelper = {
    /**
     * Answer a query based on user role and local storage data.
     * @param {string} question - User input question text
     * @param {Object} session - Current session object { userId, role, name, ... }
     * @returns {string} Answer text
     */
    answer(question, session) {
      if (!question || typeof question !== 'string') {
        return "Please ask a question about attendance, employees, or leaves.";
      }

      const q = question.toLowerCase();
      const role = session ? session.role : 'employee';
      const userId = session ? session.userId : null;

      // -----------------------------------------------------------------
      // ADMIN QUESTIONS
      // -----------------------------------------------------------------
      if (role === 'admin') {
        // 1. Total employees count
        if (q.includes('how many employees') || q.includes('total employees') || q.includes('employee count')) {
          const users = Storage.users.getAll();
          const empCount = users.filter(u => u.role === 'employee').length;
          return `We currently have ${empCount} employee(s) registered in the company[cite: 11].`;
        }

        // 2. Who is on leave today
        if (q.includes('on leave') || q.includes('leave today')) {
          const today = new Date().toISOString().slice(0, 10);
          const leaves = Storage.leaves.getAll();
          const users = Storage.users.getAll();
          const usersMap = new Map(users.map(u => [u.id, u.name]));

          const activeLeaves = leaves.filter(l => l.status === 'approved' && today >= l.startDate && today <= l.endDate);
          if (activeLeaves.length === 0) {
            return "No employees are on approved leave today[cite: 11].";
          }
          const names = activeLeaves.map(l => usersMap.get(l.userId) || 'Unknown').join(', ');
          return `${activeLeaves.length} employee(s) on leave today[cite: 11]: ${names}.`;
        }

        // 3. Who was late today
        if (q.includes('late') || q.includes('late today')) {
          const today = new Date().toISOString().slice(0, 10);
          const attendance = Storage.attendance.getAll();
          const users = Storage.users.getAll();
          const usersMap = new Map(users.map(u => [u.id, u.name]));

          const lates = attendance.filter(a => a.date === today && a.status === 'late');
          if (lates.length === 0) {
            return "No employees were marked late today[cite: 11].";
          }
          const names = lates.map(a => usersMap.get(a.userId) || 'Unknown').join(', ');
          return `${lates.length} employee(s) were late today[cite: 11]: ${names}.`;
        }
      }

      // -----------------------------------------------------------------
      // EMPLOYEE QUESTIONS
      // -----------------------------------------------------------------
      if (role === 'employee' || userId) {
        const user = Storage.users.getById(userId);
        const company = Storage.company.get() || {};
        const quota = user && user.leaveQuota != null ? Number(user.leaveQuota) : (Number(company.leaveQuota) || 15);

        // 1. Leave balance remaining
        if (q.includes('leave') || q.includes('balance') || q.includes('left') || q.includes('quota')) {
          const leaves = Storage.leaves.find(l => l.userId === userId && l.status === 'approved');
          const usedDays = leaves.reduce((sum, l) => sum + (Number(l.totalDays) || 1), 0);
          const remaining = Math.max(0, quota - usedDays);
          return `You have ${remaining} leave day(s) remaining out of your yearly quota of ${quota}[cite: 11].`;
        }

        // 2. Was I late today
        if (q.includes('late') || q.includes('did i check in')) {
          const today = new Date().toISOString().slice(0, 10);
          const attendance = Storage.attendance.find(a => a.userId === userId && a.date === today);
          if (!attendance.length) {
            return "You haven't checked in yet today[cite: 11].";
          }
          const rec = attendance[0];
          if (rec.status === 'late') {
            return `Yes, you checked in at ${rec.checkIn} and were marked late today[cite: 11].`;
          }
          return `No, you checked in at ${rec.checkIn} on time today[cite: 11].`;
        }

        // 3. Working hours / attendance summary
        if (q.includes('hour') || q.includes('work') || q.includes('week') || q.includes('attendance')) {
          const attendance = Storage.attendance.find(a => a.userId === userId);
          if (attendance.length === 0) {
            return "You have no attendance records recorded yet[cite: 11].";
          }
          const totalHours = attendance.reduce((sum, a) => sum + (Number(a.hours) || 0), 0);
          return `You have recorded a total of ${totalHours.toFixed(1)} working hours across ${attendance.length} day(s)[cite: 11].`;
        }
      }

      return "I can answer questions like 'How many employees do we have?', 'Who is on leave today?', or 'How many leaves do I have left?'[cite: 11]";
    }
  };

  global.SmartHelper = SmartHelper;
})(window);