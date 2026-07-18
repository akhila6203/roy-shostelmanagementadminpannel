import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { TextField, Button, IconButton, Box } from '@mui/material'
import { Eye, Trash2, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'
import PageTransition from '../components/PageTransition'
import MuiDataGrid from '../components/MuiDataGrid'
import DatePickerField from '../components/DatePickerField'
import RightDrawer from '../components/RightDrawer'
import CustomerDetailCards from '../components/CustomerDetailCards'
import { MergedCell, VerticalActions, CompactIconButton } from '../components/tableCells'
import { useCustomers, useHotel, useMonthlyPayments } from '../hooks/useStore'
import {
  formatCurrency, displayValue, mapStayTypeLabel,
  formatCheckInDateTime, formatCheckOutDateTime, matchSearch, normalizeDateKey,
} from '../utils/helpers'
import PageToolbar from '../components/PageToolbar'
import { filterFieldSx, toolbarSearchCompactSx } from '../utils/layout'
import { loadCustomers, loadMonthlyPayments } from '../services/dataService'
import { customersApi, bookingsApi, monthlyPaymentsApi } from '../services/endpoints'
import { useAppDispatch } from '../hooks/useStore'

const Customers = () => {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { list } = useCustomers()
  const { beds } = useHotel()
  const { tenants } = useMonthlyPayments()

  const [search, setSearch] = useState('')
  const [checkInDate, setCheckInDate] = useState('')
  const [viewOpen, setViewOpen] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [customerBookings, setCustomerBookings] = useState([])
  const [viewMonthlyDetails, setViewMonthlyDetails] = useState(null)
  const [viewLoading, setViewLoading] = useState(false)

  useEffect(() => {
    Promise.all([
      loadCustomers(dispatch),
      loadMonthlyPayments(dispatch),
      bookingsApi.list({ forCustomers: true }).then(setCustomerBookings),
    ]).catch(console.error)
  }, [dispatch])


  const getMonthlyTotals = (tenant) => {
  const history = tenant?.paymentHistory || []

  const totalAmount = history.reduce(
    (sum, p) => sum + Number(p.totalRent || 0),
    0
  )

  return totalAmount || Number(tenant?.monthlyRent || 0)
}

  const enrichedCustomers = useMemo(() => list
    .filter((c) => c.status !== 'deleted')
    .map((c) => {
    const bed = beds.find((b) => b.id === c.bedId)
    const booking = customerBookings.find((b) => String(b.customerId) === String(c.id))
    const monthlyTenant = tenants.find((t) => String(t.customerId) === String(c.id))
    const stayTypeRaw = c.stayType || booking?.stayType || (monthlyTenant ? 'Monthly' : null)
    const stayType = mapStayTypeLabel(stayTypeRaw)
    const isMonthly = stayType === 'Monthly'

    return {
      ...c,
      floorNumber: bed?.floorNumber ?? c.floorNumber ?? '—',
      roomNumber: displayValue(c.roomNumber),
      bedNumber: displayValue(c.bedNumber),
      phone: displayValue(c.phone),
      name: displayValue(c.name),
      aadhaar: displayValue(c.aadhaar),
      stayType,
      checkInDisplay: formatCheckInDateTime(c, booking),
      checkOutDisplay: formatCheckOutDateTime(c, booking),
      monthlyRent: monthlyTenant?.monthlyRent ?? c.monthlyRent,
      dueDay: monthlyTenant?.dueDay ?? c.dueDay,
      securityDeposit: c.securityDeposit ?? (isMonthly ? booking?.advancePaid : null),

      amount: booking
  ? Number(booking.totalAmount || 0)
  : isMonthly
    ? getMonthlyTotals(monthlyTenant)
    : Number(c.securityDeposit || c.monthlyRent || 0),
      // amount: Number(booking?.totalAmount ?? c.monthlyRent ?? monthlyTenant?.monthlyRent ?? c.securityDeposit ?? 0),
    }
  }), [list, beds, customerBookings, tenants])

  const filtered = useMemo(() => {
    let rows = enrichedCustomers
    const q = search.trim()
    if (q) {
      rows = rows.filter((c) => matchSearch(q, c.name, c.phone, c.aadhaar, c.roomNumber, c.bedNumber))
    }
    if (checkInDate) rows = rows.filter((c) => normalizeDateKey(c.checkInDate || c.checkInDateTime) === checkInDate)
    return rows
  }, [enrichedCustomers, search, checkInDate])

  const openView = async (row) => {
    setSelectedCustomer(row)
    setViewMonthlyDetails(null)
    setViewOpen(true)

    // if (row.stayType === 'Monthly') {
    if (row.stayType === 'Monthly' || row.stayType === 'Months') {
      setViewLoading(true)
      try {
        const details = await monthlyPaymentsApi.getByCustomerId(row.id)
        setViewMonthlyDetails(details)
      } catch {
        const activeTenant = tenants.find((t) => String(t.customerId) === String(row.id))
        if (activeTenant) setViewMonthlyDetails(activeTenant)
      } finally {
        setViewLoading(false)
      }
    }
  }

  const viewBed = selectedCustomer ? beds.find((b) => b.id === selectedCustomer.bedId) : null
  const getPaymentDate = (p) =>
  (p?.date || p?.paymentDate || p?.payment_date || '').split(/[T ]/)[0]

const getPaymentMode = (p) =>
  p?.type || p?.paymentType || p?.payment_type || p?.paymentMode || p?.payment_mode || ''

const viewBooking = useMemo(() => {
  if (!selectedCustomer) return null

  const b = customerBookings.find((item) => String(item.customerId) === String(selectedCustomer.id))
  if (!b) return null

  const payments = b.payments || []
  const completedPayments = payments.filter((p) => p.status === 'completed')

  const advanceAmount = Number(b.advancePaid || 0)
  const expectedBalanceAmount = Math.max(0, Number(b.totalAmount || 0) - advanceAmount)

  const advancePayment =
    completedPayments.find((p) => Number(p.amount || 0) === advanceAmount) ||
    completedPayments[0] ||
    null

  const balancePayment =
    completedPayments.find((p) => p.id !== advancePayment?.id && Number(p.amount || 0) === expectedBalanceAmount) ||
    completedPayments.find((p) => p.id !== advancePayment?.id) ||
    null

  const bookingDate = (b.checkInDateTime || b.checkInDate || '').split('T')[0]

  return {
    ...b,
    advancePaymentType: getPaymentMode(advancePayment) || b.advancePaymentType || b.paymentType || 'Cash',
    advancePaymentDate: getPaymentDate(advancePayment) || b.advancePaymentDate || bookingDate,
    balancePaymentType: getPaymentMode(balancePayment) || b.balancePaymentType || 'Cash',
    balancePaymentDate:
      getPaymentDate(balancePayment) ||
      b.balancePaymentDate ||
      b.balance_payment_date ||
      '',
  }
}, [selectedCustomer, customerBookings])
  // const viewBooking = selectedCustomer
  //   ? customerBookings.find((b) => String(b.customerId) === String(selectedCustomer.id))
  //   : null
  const storeMonthly = selectedCustomer
  ? tenants.find((t) => String(t.customerId) === String(selectedCustomer.id))
  : null

const viewMonthly = viewMonthlyDetails || storeMonthly
  ? {
      ...(storeMonthly || {}),
      ...(viewMonthlyDetails || {}),
      shifts: viewMonthlyDetails?.shifts || storeMonthly?.shifts || [],
    }
  : null
  // const viewMonthly = viewMonthlyDetails
  //   || (selectedCustomer ? tenants.find((t) => String(t.customerId) === String(selectedCustomer.id)) : null)

  const viewCustomerMerged = selectedCustomer && viewMonthly ? {
    ...selectedCustomer,
    checkInDateTime: selectedCustomer.checkInDateTime || viewMonthly.checkInDateTime,
    checkOutDateTime: selectedCustomer.checkOutDateTime || viewMonthly.checkOutDateTime,
    monthlyRent: viewMonthly.monthlyRent ?? selectedCustomer.monthlyRent,
    dueDay: viewMonthly.dueDay ?? selectedCustomer.dueDay,
    securityDeposit: viewMonthly.securityDeposit ?? selectedCustomer.securityDeposit,
    stayType: 'Monthly',
  } : selectedCustomer

  const handleDelete = async (customer) => {
    if (!window.confirm(`Delete customer ${customer.name}?`)) return
    try {
      await customersApi.remove(customer.id)
      await loadCustomers(dispatch)
      toast.success('Customer removed from list (payment history preserved)')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete customer')
    }
  }

  const compactColumns = useMemo(() => [
    {
      field: 'details',
      headerName: 'Customer',
      compactWidth: '82%',
      allowWrap: true,
      renderCell: ({ row }) => (
        <MergedCell lines={[
          row.name,
          row.phone,
          `Room ${row.roomNumber} · ${row.stayType}`,
        ]} />
      ),
    },
    {
      field: 'actions',
      headerName: '',
      compactWidth: '18%',
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <VerticalActions>
          <CompactIconButton color="info" onClick={() => openView(row)} title="View"><Eye /></CompactIconButton>
          {row.status === 'checked-in' && (
            <CompactIconButton color="success" onClick={() => navigate(`/checkout/${row.id}`)} title="Checkout"><LogOut /></CompactIconButton>
          )}
          <CompactIconButton color="error" onClick={() => handleDelete(row)} title="Delete"><Trash2 /></CompactIconButton>
        </VerticalActions>
      ),
    },
  ], [])

  const columns = [
    { field: 'name', headerName: 'Name', minWidth: 140 },
    { field: 'phone', headerName: 'Phone', minWidth: 130 },
    { field: 'roomNumber', headerName: 'Room', width: 80 },
    { field: 'stayType', headerName: 'Stay Type', width: 100 },
    { field: 'checkInDisplay', headerName: 'Check-In Date & Time', minWidth: 160 },
    { field: 'checkOutDisplay', headerName: 'Check-Out Date & Time', minWidth: 160 },
    { field: 'amount', headerName: 'Amount', minWidth: 110, valueFormatter: (v) => formatCurrency(v) },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 100,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <div className="flex items-center gap-0.5 h-full">
          <IconButton size="small" color="info" onClick={() => openView(row)} title="View"><Eye size={16} /></IconButton>
          {/* {row.status === 'checked-in' && (
            <IconButton size="small" color="success" onClick={() => navigate(`/checkout/${row.id}`)} title="Checkout">
              <LogOut size={16} />
            </IconButton>
          )} */}
          <IconButton size="small" color="error" onClick={() => handleDelete(row)} title="Delete"><Trash2 size={16} /></IconButton>
        </div>
      ),
    },
  ]

  return (
    <PageTransition className="page-container">
      <PageToolbar
        filters={(
          <>
            <TextField label="Search" placeholder="Search customer..." value={search} onChange={(e) => setSearch(e.target.value)} sx={toolbarSearchCompactSx} size="small" />
            <DatePickerField label="Check-In Date" value={checkInDate} onChange={setCheckInDate} sx={{ ...filterFieldSx, flex: { xs: '0 0 auto', md: '1 1 180px' }, minWidth: { xs: 130, md: 180 }, display: { xs: 'none', sm: 'block' } }} />
          </>
        )}
        secondary={(
          <DatePickerField label="Check-In Date" value={checkInDate} onChange={setCheckInDate} sx={{ ...filterFieldSx, display: { xs: 'block', sm: 'none' }, width: '100%' }} />
        )}
      />

      <MuiDataGrid rows={filtered} columns={columns} compactColumns={compactColumns} pageSize={10} noHorizontalScroll filterKey={`${search}|${checkInDate}`} />

      <RightDrawer
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        title="Customer Details"
        variant="view"
        compact
        footer={<Button onClick={() => setViewOpen(false)} sx={{ height: 44 }}>Close</Button>}
      >
        {viewCustomerMerged && (
          <CustomerDetailCards
            customer={viewCustomerMerged}
            booking={viewBooking}
            bed={viewBed}
            monthlyTenant={viewMonthly}
          />
        )}
        {viewLoading && (
          <Box sx={{ py: 2, textAlign: 'center', color: 'text.secondary', fontSize: '0.875rem' }}>
            Loading payment details…
          </Box>
        )}
      </RightDrawer>
    </PageTransition>
  )
}

export default Customers

