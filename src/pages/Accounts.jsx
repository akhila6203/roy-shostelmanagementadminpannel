import { useState, useMemo, useCallback } from 'react'
import { TextField, Typography, Box, Button, IconButton, CircularProgress } from '@mui/material'
import { Eye, Download } from 'lucide-react'
import toast from 'react-hot-toast'
import PageTransition from '../components/PageTransition'
import MuiDataGrid from '../components/MuiDataGrid'
import DatePickerField from '../components/DatePickerField'
import RightDrawer from '../components/RightDrawer'
import FilterSection from '../components/FilterSection'
import { formatCurrency, formatDate } from '../utils/helpers'
import { expenseFilterFieldSx } from '../utils/layout'
import { incomeApi } from '../services/endpoints'
import { buildListParams, downloadBlob, useAutoListFilters, validateDateRange } from '../utils/reportHelpers'

const emptyFilters = {
  fromDate: '',
  toDate: '',
  search: '',
}

const filterItemSx = {
  flex: { xs: '1 1 calc(50% - 8px)', lg: '0 0 auto' },
  minWidth: { xs: 0, lg: 130 },
  maxWidth: { lg: 150 },
}

const Accounts = () => {
  const [rows, setRows] = useState([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [downloading, setDownloading] = useState(false)
  const [viewRow, setViewRow] = useState(null)

  const fetchIncome = useCallback(async (filterParams) => {
    try {
      const data = await incomeApi.list(buildListParams({
        ...filterParams,
        limit: 500,
        sortBy: 'date',
        sortOrder: 'desc',
      }))
      setRows(data?.list || [])
      setTotalAmount(data?.totalAmount || 0)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load income records')
      setRows([])
      setTotalAmount(0)
    }
  }, [])

  const { filters, updateFilters, loading, debouncedSearch } = useAutoListFilters(fetchIncome, emptyFilters)

  const handleDownloadPdf = async () => {
    const dateError = validateDateRange(filters.fromDate, filters.toDate)
    if (dateError) {
      toast.error(dateError)
      return
    }
    setDownloading(true)
    try {
      const blob = await incomeApi.downloadPdf(buildListParams({
        ...filters,
        search: debouncedSearch,
        sortBy: 'date',
        sortOrder: 'desc',
      }))
      downloadBlob(blob, `income-report-${new Date().toISOString().split('T')[0]}.pdf`)
      toast.success('Income report downloaded')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to download income report')
    } finally {
      setDownloading(false)
    }
  }

  const columns = useMemo(() => [
    { field: 'date', headerName: 'Date', flex: 1, minWidth: 110, valueFormatter: (v) => formatDate(v) },
    { field: 'description', headerName: 'Description', flex: 1, minWidth: 180 },
    { field: 'category', headerName: 'Category', width: 110 },
    { field: 'amount', headerName: 'Amount', width: 110, valueFormatter: (v) => formatCurrency(v) },
    // { field: 'createdBy', headerName: 'Created By', width: 120, valueFormatter: (v) => v || '—' },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 70,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <IconButton size="small" color="info" onClick={() => setViewRow(row)} title="View">
          <Eye size={16} />
        </IconButton>
      ),
    },
  ], [])

  const compactColumns = useMemo(() => [
    { field: 'date', headerName: 'Date', flex: 1, minWidth: 90, valueFormatter: (v) => formatDate(v) },
    { field: 'amount', headerName: 'Amount', width: 90, valueFormatter: (v) => formatCurrency(v) },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 52,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <IconButton size="small" color="info" onClick={() => setViewRow(row)} title="View">
          <Eye size={15} />
        </IconButton>
      ),
    },
  ], [])

  const filterKey = `${filters.fromDate}|${filters.toDate}|${debouncedSearch}`

  
  return (
    <PageTransition className="page-container">
      <FilterSection>
        <Box
          sx={{
            display: 'flex',
            flexWrap: { xs: 'wrap', lg: 'nowrap' },
            alignItems: 'center',
            gap: 2,
            width: '100%',
          }}
        >
          <DatePickerField
            label="From "
            value={filters.fromDate}
            onChange={(fromDate) => updateFilters({ fromDate })}
            sx={{ ...expenseFilterFieldSx, ...filterItemSx }}
          />
          <DatePickerField
            label="To "
            value={filters.toDate}
            onChange={(toDate) => updateFilters({ toDate })}
            sx={{ ...expenseFilterFieldSx, ...filterItemSx }}
          />
          <TextField
            label="Search"
            placeholder="Search description or category..."
            value={filters.search}
            onChange={(e) => updateFilters({ search: e.target.value })}
            size="small"
            sx={{ ...expenseFilterFieldSx, ...filterItemSx, flex: { xs: '1 1 calc(50% - 8px)', lg: '1 1 180px' }, maxWidth: { lg: 220 } }}
          />
          <Button
            variant="outlined"
            startIcon={downloading ? <CircularProgress size={16} /> : <Download size={16} />}
            onClick={handleDownloadPdf}
            disabled={downloading || loading}
            sx={{ height: 44, px: 2, flexShrink: 0, ...filterItemSx }}
          >
             PDF
          </Button>
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              px: 1.5,
              py: 0.75,
              minHeight: 40,
              borderRadius: 1,
              border: '1px solid #e2e8f0',
              bgcolor: '#f8fafc',
              flexShrink: 0,
              ...filterItemSx,
              width: { xs: '100%', lg: 'auto' },
            }}
          >
            <Typography variant="caption" sx={{ color: '#64748b', lineHeight: 1.2, fontSize: '0.6875rem' }}>
              Total Income
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: '#0f172a', lineHeight: 1.3, fontSize: '0.8125rem' }}>
              {formatCurrency(totalAmount)}
            </Typography>
          </Box>
        </Box>
      </FilterSection>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={32} />
        </Box>
      ) : (
        <MuiDataGrid
          rows={rows}
          columns={columns}
          compactColumns={compactColumns}
          pageSize={10}
          noHorizontalScroll
          filterKey={filterKey}
        />
      )}

      <RightDrawer
        open={!!viewRow}
        onClose={() => setViewRow(null)}
        title={`Income — ${viewRow ? formatDate(viewRow.date) : ''}`}
        variant="view"
        compact
        footer={<Button onClick={() => setViewRow(null)} sx={{ height: 44 }}>Close</Button>}
      >
        {viewRow && (
          <Box sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 1, bgcolor: '#fafbfc' }}>
            {[
              ['Date', formatDate(viewRow.date)],
              ['Description', viewRow.description || '—'],
              ['Category', viewRow.category || '—'],
              ['Amount', formatCurrency(viewRow.amount)],
              // ['Created By', viewRow.createdBy || '—'],
            ].map(([label, value]) => (
              <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, borderBottom: '1px solid #f1f5f9', '&:last-child': { borderBottom: 0 } }}>
                <Typography variant="body2" sx={{ color: '#64748b' }}>{label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right', maxWidth: '65%' }}>{value}</Typography>
              </Box>
            ))}
          </Box>
        )}
      </RightDrawer>
    </PageTransition>
  )
}

export default Accounts
