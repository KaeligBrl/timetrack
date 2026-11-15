'use client'

import { ReactNode, useState } from 'react'

type Tab = { id: string; label: string; content: ReactNode }

export function SettingsTabs({ tabs }: { tabs: Tab[] }) {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id ?? '')
  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Rubriques des paramètres" className="flex flex-wrap gap-2 border-b">
        {tabs.map((tab) => (
          <button key={tab.id} id={`settings-tab-${tab.id}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`settings-panel-${tab.id}`} onClick={() => setActiveTab(tab.id)} className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${activeTab === tab.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => activeTab === tab.id ? <section key={tab.id} id={`settings-panel-${tab.id}`} role="tabpanel" aria-labelledby={`settings-tab-${tab.id}`}>{tab.content}</section> : null)}
    </div>
  )
}
