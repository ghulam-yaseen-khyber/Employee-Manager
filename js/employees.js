/**
 * employees.js
 * -----------------------------------------------------------------------
 * HCM Lite — Employee Management (Admin only)
 * -----------------------------------------------------------------------
 * Responsibilities:
 *  - Enforce Admin-only access via hcm_session
 *  - List all employees from hcm_users (excluding admins)
 *  - Search + department filter
 *  - Add / Edit employees via modal form with validation
 *  - Delete employees (and clean up their attendance + leave records)
 *
 * Depends on: js/storage.js (global `Storage` object)
 * -----------------------------------------------------------------------
 */

(function () {
  'use strict';

  /** =====================================================================
   * 1. Auth Guard — Admin only
   * =================================================================== */
  const session = Storage.session.get();
  const company = Storage.company.get();

  if (!company || !session || !session.userId || session.role !== 'admin') {
    window.location.href = 'index.html';
    return;
  }

  /** =====================================================================
   * 2. DOM References
   * =================================================================== */
  const $ = (id) => document.getElementById(id);

  // Shell
  const sidebar = $('sidebar');
  const sidebarOverlay = $('sidebarOverlay');
  const menuToggle = $('menuToggle');
  const logoutLink = $('logoutLink');
  const toastContainer = $('toastContainer');

  // Stats
  const statTotal = $('statTotal');
  const statDepartments = $('statDepartments');
  const statPayroll = $('statPayroll');

  // Table + filters
  const searchInput = $('searchInput');
  const departmentFilter = $('departmentFilter');
  const tableBody = $('employeesTableBody');
  const emptyState = $('emptyState');
  const emptyTitle = $('emptyTitle');
  const emptyMessage = $('emptyMessage');
  const resultsCount = $('resultsCount');

  // Employee modal
  const addEmployeeBtn = $('addEmployeeBtn');
  const employeeModal = $('employeeModal');
  const modalTitle = $('modalTitle');
  const modalCloseBtn = $('modalCloseBtn');
  const modalCancelBtn = $('modalCancelBtn');
  const modalSubmitBtn = $('modalSubmitBtn');
  const modalAlert = $('modalAlert');
  const employeeForm = $('employeeForm');
  const passwordToggle = $('passwordToggle');
  const passwordRequiredMark = $('passwordRequiredMark');
  const passwordHint = $('passwordHint');
  const departmentSuggestions = $('departmentSuggestions');

  // Form fields
  const fields = {
    employeeId: $('employeeId'),
    name: $('name'),
    email: $('email'),
    password: $('password'),
    department: $('department'),
    position: $('position'),
    salary: $('salary'),
    joinDate: $('joinDate'),
  };

  // Delete modal
  const deleteModal = $('deleteModal');
  const deleteEmployeeName = $('deleteEmployeeName');
  const deleteCloseBtn = $('deleteCloseBtn');
  const deleteCancelBtn = $('deleteCancelBtn');
  const deleteConfirmBtn = $('deleteConfirmBtn');

  /** State */
  let pendingDeleteId = null;
  const VALIDATED_FIELDS = ['name', 'email', 'password', 'department', 'position', 'salary', 'joinDate'];

  /** =====================================================================
   * 3. Shell behaviour (sidebar, logout, user chip)
   * =================================================================== */
  menuToggle.addEventListener('click', () => {
    sidebar.classList.add('open');
    sidebarOverlay.classList.add('show');
  });

  sidebarOverlay.addEventListener('click', () => {
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('show');
  });

  logoutLink.addEventListener('click', (event) => {
    event.preventDefault();
    Storage.session.clear();
    window.location.href = 'index.html';
  });

  function renderUserChip() {
    $('userAvatar').textContent = getInitials(session.name) || 'A';
    $('userName').textContent = session.name || 'Admin';
  }

  /** =====================================================================
   * 4. Utility helpers
   * =================================================================== */
  function getInitials(name) {
    return (name || '?')
      .split(' ')
      .filter(Boolean)
      .map((part) => part.charAt(0))
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  }

  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return num.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  /** =====================================================================
   * 5. Data access
   * =================================================================== */
  function getEmployees() {
    return Storage.users.getAll().filter((user) => user.role !== 'admin');
  }

  function getDepartments(employees) {
    const set = new Set(
      employees
        .map((emp) => (emp.department || '').trim())
        .filter(Boolean)
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  /** =====================================================================
   * 6. Rendering
   * =================================================================== */
  function renderStats(employees) {
    statTotal.textContent = employees.length;
    statDepartments.textContent = getDepartments(employees).length;
    const payroll = employees.reduce((sum, emp) => sum + (Number(emp.salary) || 0), 0);
    statPayroll.textContent = formatCurrency(payroll);
  }

  function renderDepartmentFilter(employees) {
    const currentValue = departmentFilter.value;
    const departments = getDepartments(employees);

    departmentFilter.innerHTML = '<option value="">All Departments</option>';
    departmentSuggestions.innerHTML = '';

    departments.forEach((dept) => {
      const option = document.createElement('option');
      option.value = dept;
      option.textContent = dept;
      departmentFilter.appendChild(option);

      const suggestion = document.createElement('option');
      suggestion.value = dept;
      departmentSuggestions.appendChild(suggestion);
    });

    // Preserve selection if it still exists
    if (departments.includes(currentValue)) {
      departmentFilter.value = currentValue;
    }
  }

  function getFilteredEmployees(employees) {
    const query = searchInput.value.trim().toLowerCase();
    const dept = departmentFilter.value;

    return employees.filter((emp) => {
      const matchesDept = !dept || (emp.department || '') === dept;
      if (!matchesDept) return false;

      if (!query) return true;

      const haystack = [emp.name, emp.email, emp.position, emp.department]
        .map((v) => (v || '').toLowerCase())
        .join(' ');
      return haystack.includes(query);
    });
  }

  function renderTable() {
    const allEmployees = getEmployees();
    const filtered = getFilteredEmployees(allEmployees).sort((a, b) =>
      (a.name || '').localeCompare(b.name || '')
    );

    tableBody.innerHTML = '';

    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      if (allEmployees.length === 0) {
        emptyTitle.textContent = 'No employees yet';
        emptyMessage.textContent = 'Click "Add New Employee" to create your first team member.';
      } else {
        emptyTitle.textContent = 'No matching employees';
        emptyMessage.textContent = 'Try adjusting your search or department filter.';
      }
    } else {
      emptyState.classList.add('hidden');
    }

    filtered.forEach((emp) => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>
          <span class="mobile-label">Employee</span>
          <div class="cell-employee">
            <div class="cell-employee__avatar">${getInitials(emp.name)}</div>
            <div>
              <div class="cell-employee__name">${escapeHtml(emp.name)}</div>
              <div class="cell-employee__meta">${escapeHtml(emp.email)}</div>
            </div>
          </div>
        </td>
        <td><span class="mobile-label">Department</span>${escapeHtml(emp.department || '—')}</td>
        <td><span class="mobile-label">Position</span>${escapeHtml(emp.position || '—')}</td>
        <td><span class="mobile-label">Join Date</span>${formatDate(emp.joinDate)}</td>
        <td class="salary-cell"><span class="mobile-label">Salary</span>${formatCurrency(emp.salary)}</td>
        <td>
          <span class="mobile-label">Actions</span>
          <div class="row-actions">
            <button class="btn btn-sm btn-secondary" data-edit="${emp.id}">Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-delete="${emp.id}">Delete</button>
          </div>
        </td>
      `;
      tableBody.appendChild(row);
    });

    resultsCount.textContent =
      filtered.length === allEmployees.length
        ? `Showing ${allEmployees.length} employee${allEmployees.length === 1 ? '' : 's'}`
        : `Showing ${filtered.length} of ${allEmployees.length} employees`;
  }

  function refresh() {
    const employees = getEmployees();
    renderStats(employees);
    renderDepartmentFilter(employees);
    renderTable();
  }

  /** =====================================================================
   * 7. Modal handling
   * =================================================================== */
  function setFieldError(fieldId, message) {
    const group = $(`group-${fieldId}`);
    const errorEl = $(`error-${fieldId}`);
    if (group) group.classList.add('has-error');
    if (errorEl) errorEl.textContent = message || '';
  }

  function clearFieldError(fieldId) {
    const group = $(`group-${fieldId}`);
    const errorEl = $(`error-${fieldId}`);
    if (group) group.classList.remove('has-error');
    if (errorEl) errorEl.textContent = '';
  }

  function clearAllErrors() {
    VALIDATED_FIELDS.forEach(clearFieldError);
    modalAlert.textContent = '';
    modalAlert.classList.add('hidden');
  }

  function showModalAlert(message) {
    modalAlert.textContent = message;
    modalAlert.classList.remove('hidden');
  }

  function resetForm() {
    employeeForm.reset();
    fields.employeeId.value = '';
    fields.password.type = 'password';
    passwordToggle.textContent = 'SHOW';
    clearAllErrors();
  }

  function openAddModal() {
    resetForm();
    modalTitle.textContent = 'Add New Employee';
    modalSubmitBtn.textContent = 'Add Employee';
    passwordRequiredMark.style.display = '';
    passwordHint.textContent = 'Employee will use this to sign in.';
    fields.password.placeholder = 'At least 6 characters';
    fields.joinDate.value = new Date().toISOString().slice(0, 10);
    employeeModal.classList.remove('hidden');
    setTimeout(() => fields.name.focus(), 50);
  }

  function openEditModal(employeeId) {
    const employee = Storage.users.getById(employeeId);
    if (!employee) {
      showToast('Employee not found.', 'danger');
      return;
    }

    resetForm();
    modalTitle.textContent = 'Edit Employee';
    modalSubmitBtn.textContent = 'Save Changes';
    passwordRequiredMark.style.display = 'none';
    passwordHint.textContent = 'Leave blank to keep the current password.';
    fields.password.placeholder = 'Leave blank to keep current password';

    fields.employeeId.value = employee.id;
    fields.name.value = employee.name || '';
    fields.email.value = employee.email || '';
    fields.department.value = employee.department || '';
    fields.position.value = employee.position || '';
    fields.salary.value = employee.salary != null ? employee.salary : '';
    fields.joinDate.value = employee.joinDate || '';

    employeeModal.classList.remove('hidden');
    setTimeout(() => fields.name.focus(), 50);
  }

  function closeModal() {
    employeeModal.classList.add('hidden');
    resetForm();
  }

  passwordToggle.addEventListener('click', () => {
    const isHidden = fields.password.type === 'password';
    fields.password.type = isHidden ? 'text' : 'password';
    passwordToggle.textContent = isHidden ? 'HIDE' : 'SHOW';
  });

  addEmployeeBtn.addEventListener('click', openAddModal);
  modalCloseBtn.addEventListener('click', closeModal);
  modalCancelBtn.addEventListener('click', closeModal);

  employeeModal.addEventListener('click', (event) => {
    if (event.target === employeeModal) closeModal();
  });

  /** =====================================================================
   * 8. Validation
   * =================================================================== */
  function validateForm(isEditMode) {
    clearAllErrors();
    let isValid = true;

    const name = fields.name.value.trim();
    const email = fields.email.value.trim().toLowerCase();
    const password = fields.password.value;
    const department = fields.department.value.trim();
    const position = fields.position.value.trim();
    const salaryRaw = fields.salary.value;
    const salary = Number(salaryRaw);
    const joinDate = fields.joinDate.value;
    const currentId = fields.employeeId.value;

    if (!name) {
      setFieldError('name', 'Full name is required.');
      isValid = false;
    }

    if (!email) {
      setFieldError('email', 'Email address is required.');
      isValid = false;
    } else if (!isValidEmail(email)) {
      setFieldError('email', 'Enter a valid email address.');
      isValid = false;
    } else {
      // Unique email check (across ALL users including admin)
      const duplicate = Storage.users
        .getAll()
        .find((u) => (u.email || '').toLowerCase() === email && u.id !== currentId);
      if (duplicate) {
        setFieldError('email', 'An account with this email already exists.');
        isValid = false;
      }
    }

    if (!isEditMode) {
      if (!password) {
        setFieldError('password', 'Password is required.');
        isValid = false;
      } else if (password.length < 6) {
        setFieldError('password', 'Password must be at least 6 characters.');
        isValid = false;
      }
    } else if (password && password.length < 6) {
      setFieldError('password', 'Password must be at least 6 characters.');
      isValid = false;
    }

    if (!department) {
      setFieldError('department', 'Department is required.');
      isValid = false;
    }

    if (!position) {
      setFieldError('position', 'Position is required.');
      isValid = false;
    }

    if (salaryRaw === '' || isNaN(salary)) {
      setFieldError('salary', 'Monthly salary is required.');
      isValid = false;
    } else if (salary <= 0) {
      setFieldError('salary', 'Salary must be greater than zero.');
      isValid = false;
    }

    if (!joinDate) {
      setFieldError('joinDate', 'Join date is required.');
      isValid = false;
    }

    return isValid;
  }

  /** =====================================================================
   * 9. Save (Add / Edit)
   * =================================================================== */
  employeeForm.addEventListener('submit', (event) => {
    event.preventDefault();

    const isEditMode = Boolean(fields.employeeId.value);

    if (!validateForm(isEditMode)) {
      showModalAlert('Please correct the highlighted fields.');
      return;
    }

    const payload = {
      name: fields.name.value.trim(),
      email: fields.email.value.trim().toLowerCase(),
      department: fields.department.value.trim(),
      position: fields.position.value.trim(),
      salary: Number(fields.salary.value),
      joinDate: fields.joinDate.value,
      updatedAt: new Date().toISOString(),
    };

    if (isEditMode) {
      if (fields.password.value) {
        payload.password = fields.password.value;
      }
      const updated = Storage.users.update(fields.employeeId.value, payload);
      if (updated) {
        showToast(`${updated.name} updated successfully.`, 'success');
      } else {
        showToast('Failed to update employee.', 'danger');
        return;
      }
    } else {
      const newEmployee = {
        id: Storage.generateId('user'),
        ...payload,
        password: fields.password.value,
        role: 'employee',
        status: 'active',
        leaveQuota: company.leaveQuota != null ? Number(company.leaveQuota) : 0,
        createdAt: new Date().toISOString(),
      };
      Storage.users.add(newEmployee);
      showToast(`${newEmployee.name} added. They can now sign in.`, 'success');
    }

    closeModal();
    refresh();
  });

  /** =====================================================================
   * 10. Delete
   * =================================================================== */
  function openDeleteModal(employeeId) {
    const employee = Storage.users.getById(employeeId);
    if (!employee) {
      showToast('Employee not found.', 'danger');
      return;
    }
    pendingDeleteId = employeeId;
    deleteEmployeeName.textContent = employee.name || 'this employee';
    deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    pendingDeleteId = null;
    deleteModal.classList.add('hidden');
  }

  deleteConfirmBtn.addEventListener('click', () => {
    if (!pendingDeleteId) return;

    const employee = Storage.users.getById(pendingDeleteId);
    const removed = Storage.users.remove(pendingDeleteId);

    if (removed) {
      // Clean up related attendance and leave records
      const remainingAttendance = Storage.attendance
        .getAll()
        .filter((rec) => rec.userId !== pendingDeleteId);
      Storage.attendance.setAll(remainingAttendance);

      const remainingLeaves = Storage.leaves
        .getAll()
        .filter((leave) => leave.userId !== pendingDeleteId);
      Storage.leaves.setAll(remainingLeaves);

      showToast(`${employee ? employee.name : 'Employee'} deleted.`, 'success');
    } else {
      showToast('Failed to delete employee.', 'danger');
    }

    closeDeleteModal();
    refresh();
  });

  deleteCloseBtn.addEventListener('click', closeDeleteModal);
  deleteCancelBtn.addEventListener('click', closeDeleteModal);
  deleteModal.addEventListener('click', (event) => {
    if (event.target === deleteModal) closeDeleteModal();
  });

  /** =====================================================================
   * 11. Table action delegation + filters
   * =================================================================== */
  tableBody.addEventListener('click', (event) => {
    const editBtn = event.target.closest('[data-edit]');
    if (editBtn) {
      openEditModal(editBtn.getAttribute('data-edit'));
      return;
    }
    const deleteBtn = event.target.closest('[data-delete]');
    if (deleteBtn) {
      openDeleteModal(deleteBtn.getAttribute('data-delete'));
    }
  });

  searchInput.addEventListener('input', renderTable);
  departmentFilter.addEventListener('change', renderTable);

  // Close modals with Escape key
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!employeeModal.classList.contains('hidden')) closeModal();
    if (!deleteModal.classList.contains('hidden')) closeDeleteModal();
  });

  /** =====================================================================
   * 12. Init
   * =================================================================== */
  renderUserChip();
  refresh();
})();
