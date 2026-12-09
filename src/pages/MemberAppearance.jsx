import React, {useSyncExternalStore} from 'react'

function subscribe(callback) {
  window.addEventListener('member-appearance-applied', callback)
  return () => window.removeEventListener('member-appearance-applied', callback)
}
const preference = () => document.documentElement.dataset.memberPreference || 'system'


export function MemberAppearance() {
  const value = useSyncExternalStore(subscribe, preference)
  return <label className="field member-appearance">Appearance
    <select value={value}
      onChange={event => window.dispatchEvent(new CustomEvent('member-theme-change', {detail: event.target.value}))}>
      <option value="system">Use device setting</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>
}
