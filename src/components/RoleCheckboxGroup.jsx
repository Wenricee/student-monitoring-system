const ROLES = [
  { value: 'teacher', label: 'Teacher' },
  { value: 'student', label: 'Student' },
  { value: 'parent', label: 'Parent' },
];

export default function RoleCheckboxGroup({ idPrefix, selectedRole, onChange, error }) {
  return (
    <div className="mb-3">
      <span className="form-label fw-semibold d-block">Select Role</span>
      <div className="d-flex flex-wrap gap-3" role="radiogroup" aria-label="Select Role">
        {ROLES.map((role) => {
          const inputId = `${idPrefix}-role-${role.value}`;
          const isSelected = selectedRole === role.value;
          return (
            <label
              key={role.value}
              htmlFor={inputId}
              className="form-check d-inline-flex align-items-center gap-2 mb-0 py-1"
            >
              <input
                id={inputId}
                type="radio"
                name={`${idPrefix}-role`}
                value={role.value}
                checked={isSelected}
                onChange={() => onChange(role.value)}
                className="form-check-input mt-0 rounded-1"
              />
              <span className="form-check-label">{role.label}</span>
            </label>
          );
        })}
      </div>
      {error && <div className="text-danger small mt-1">{error}</div>}
    </div>
  );
}
