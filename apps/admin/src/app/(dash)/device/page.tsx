'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { PageHeader } from '../../../components/ui'
import { StatusTab } from '../../../components/device/StatusTab'
import { CameraTab } from '../../../components/device/CameraTab'
import { PrinterTab } from '../../../components/device/PrinterTab'
import { LogsTab } from '../../../components/device/LogsTab'

const TABS = [
  { id: 'status', label: 'Status', View: StatusTab },
  { id: 'camera', label: 'Kamera', View: CameraTab },
  { id: 'printer', label: 'Printer', View: PrinterTab },
  { id: 'logs', label: 'Log', View: LogsTab },
]

export default function DevicePage() {
  return <Suspense fallback={null}><DeviceTabs /></Suspense>
}

function DeviceTabs() {
  const router = useRouter()
  const params = useSearchParams()
  const tab = TABS.find((t) => t.id === params.get('tab')) || TABS[0]

  return (
    <div>
      <PageHeader title="Perangkat" hint="Kesehatan booth, kamera, printer, dan log dalam satu tempat." />
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === tab.id}
            onClick={() => router.replace(`/device?tab=${t.id}`)}
            className={`tab rounded-none bg-transparent ${t.id === tab.id ? 'tab-active' : ''}`}
            style={{ minHeight: 0 }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <tab.View />
    </div>
  )
}
