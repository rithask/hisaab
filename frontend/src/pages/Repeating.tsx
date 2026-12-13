import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { Page, Segmented, PageHeader, MORE } from '../components/ui'
import { BillsPart } from './Bills'
import { SubscriptionsPart } from './Subscriptions'

export default function Repeating() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'subscriptions' ? 'subscriptions' : 'upcoming'
  return (
    <Page>
      <PageHeader back={MORE} title="Bills &amp; subscriptions" />
      <Segmented className="mb-4 w-full" value={view} onChange={value => setParams({ view: value }, { replace: true })}
        options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'subscriptions', label: 'Subscriptions' }]} />
      {view === 'upcoming' ? <BillsPart /> : <SubscriptionsPart />}
    </Page>
  )
}

/** The old addresses (/bills, /subscriptions) still work. */
export function ToRepeating() {
  const { pathname } = useLocation()
  return <Navigate to={pathname === '/subscriptions' ? '/repeating?view=subscriptions' : '/repeating'} replace />
}
