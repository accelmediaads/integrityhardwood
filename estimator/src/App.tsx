import { createBrowserRouter } from 'react-router-dom'
import { RequireOwner } from './features/auth/RequireOwner'
import { Layout } from './ui/Layout'
import { HomeScreen } from './screens/HomeScreen'
import { EstimateEditor } from './screens/EstimateEditor'
import { SettingsScreen } from './screens/SettingsScreen'
import { BidPreview } from './screens/BidPreview'
import { ScheduleScreen } from './screens/ScheduleScreen'
import { MaterialsPullScreen } from './screens/MaterialsPullScreen'
import { ReportsScreen } from './screens/ReportsScreen'
import { AcceptanceFormScreen } from './screens/AcceptanceFormScreen'
import { AcceptancePreview } from './screens/AcceptancePreview'
import { JobsArchiveScreen } from './screens/JobsArchiveScreen'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'schedule', element: <ScheduleScreen /> },
      { path: 'reports', element: <ReportsScreen /> },
      {
        path: 'estimate/:id',
        children: [
          { index: true, element: <EstimateEditor /> },
          { path: 'bid', element: <BidPreview /> },
          { path: 'acceptance', element: <AcceptanceFormScreen /> },
          { path: 'acceptance/preview', element: <AcceptancePreview /> },
          { path: 'materials', element: <MaterialsPullScreen /> },
        ],
      },
      {
        path: 'settings',
        element: (
          <RequireOwner>
            <SettingsScreen />
          </RequireOwner>
        ),
      },
      {
        path: 'settings/archive',
        element: (
          <RequireOwner>
            <JobsArchiveScreen />
          </RequireOwner>
        ),
      },
    ],
  },
])
