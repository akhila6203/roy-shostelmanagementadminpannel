import { useState, useMemo, useCallback } from 'react'
import { Button, IconButton, TextField, Dialog, DialogTitle, DialogContent, Stack, Typography, Box, CircularProgress } from '@mui/material'
import { Plus, Pencil, Trash2, Eye, Download } from 'lucide-react'
import toast from 'react-hot-toast'
import PageTransition from '../components/PageTransition'
import MuiDataGrid from '../components/MuiDataGrid'
import DatePickerField from '../components/DatePickerField'
import RightDrawer from '../components/RightDrawer'
import DrawerFormStack from '../components/DrawerFormStack'
import FilterSection from '../components/FilterSection'
import { useExpenses, useAppDispatch } from '../hooks/useStore'
import { loadExpenses } from '../services/dataService'
import { expensesApi } from '../services/endpoints'
import { formatCurrency, formatDate, getImageSrc } from '../utils/helpers'
import { fileStateFromUrl, resolveImageForSubmit } from '../utils/fileHelpers'
import PageToolbar from '../components/PageToolbar'
import { fieldSx, primaryButtonSx, expenseFilterFieldSx, toolbarButtonSx } from '../utils/layout'
import { GridActions } from '../components/tableCells'
import FileUpload from '../components/FileUpload'
import { buildListParams, downloadBlob, useAutoListFilters, validateDateRange } from '../utils/reportHelpers'
import { validateExpenseForm } from '../utils/validators'

const TYPE_LABELS = {
  maintenance: 'Maintenance',
  utilities: 'Utilities',
  supplies: 'Supplies',
  staff: 'Staff',
  miscellaneous: 'Miscellaneous',
}

const emptyForm = {
  type: '',
  date: '',
  amount: '',
  description: '',
  receipt: null,
}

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

const Expenses = () => {
  const expensesData = useExpenses()
  const dispatch = useAppDispatch()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editExpense, setEditExpense] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formErrors, setFormErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [receiptFile, setReceiptFile] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [viewExpense, setViewExpense] = useState(null)
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalRecords, setTotalRecords] = useState(0)
  const [downloading, setDownloading] = useState(false)

  const expensesList = expensesData?.list || []

  const fetchExpenses = useCallback(async (filterParams) => {
    try {
      const data = await loadExpenses(dispatch, buildListParams({
        ...filterParams,
        limit: 500,
        sortBy: 'date',
        sortOrder: 'desc',
      }))
      setTotalAmount(data?.totalAmount || 0)
      setTotalRecords(data?.total || (data?.list?.length ?? 0))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load expenses')
      setTotalAmount(0)
      setTotalRecords(0)
    }
  }, [dispatch])

  const { filters, updateFilters, loading, debouncedSearch } = useAutoListFilters(fetchExpenses, emptyFilters)

  const updateForm = (patch) => setForm((prev) => ({ ...prev, ...patch }))

  const validateFormState = () => validateExpenseForm(form, receiptFile, { requireReceipt: true })

  const touchField = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
    const errors = validateFormState()
    setFormErrors((prev) => ({ ...prev, [field]: errors[field] }))
  }

  const tableRows = useMemo(
    () =>
      expensesList.map((e) => ({
        id: e.id,
        type: TYPE_LABELS[e.type] || e.type || '—',
        date: e.date,
        amount: e.amount,
        description: e.description || '—',
        expense: e,
      })),
    [expensesList],
  )

  const handleDownloadPdf = async () => {
    const dateError = validateDateRange(filters.fromDate, filters.toDate)
    if (dateError) {
      toast.error(dateError)
      return
    }
    setDownloading(true)
    try {
      const blob = await expensesApi.downloadPdf(buildListParams({
        ...filters,
        search: debouncedSearch,
        sortBy: 'date',
        sortOrder: 'desc',
      }))
      downloadBlob(blob, `expense-report-${new Date().toISOString().split('T')[0]}.pdf`)
      toast.success('Expense report downloaded')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to download expense report')
    } finally {
      setDownloading(false)
    }
  }

  const handleOpenDrawer = (expense = null) => {
    setFormErrors({})
    setTouched({})
    if (expense) {
      setEditExpense(expense)
      setForm({
        type: TYPE_LABELS[expense.type] || expense.type || '',
        date: expense.date || '',
        amount: expense.amount ?? '',
        description: expense.description || '',
        receipt: expense.receipt || null,
      })
      const receiptUrl = expense.receipt || expense.receipt_url || null
setReceiptFile(receiptUrl ? fileStateFromUrl(receiptUrl, 'receipt.jpg') : null)
      // setReceiptFile(expense.receipt ? fileStateFromUrl(expense.receipt, 'receipt.jpg') : null)
    } else {
      setEditExpense(null)
      setForm(emptyForm)
      setReceiptFile(null)
    }
    setDrawerOpen(true)
  }

  const handleCloseDrawer = () => {
    setDrawerOpen(false)
    setEditExpense(null)
    setForm(emptyForm)
    setFormErrors({})
    setTouched({})
    setReceiptFile(null)
  }

  const handleSave = async () => {
    const errors = validateExpenseForm(form, receiptFile, { requireReceipt: true })
    setFormErrors(errors)
    setTouched({
      type: true,
      date: true,
      amount: true,
      receipt: true,
    })
    if (Object.keys(errors).length) return

    try {
      const receipt = await resolveImageForSubmit(receiptFile, editExpense?.receipt, 'receipt')

      const payload = {
        ...form,
        type: form.type.trim(),
        amount: Number(form.amount),
        receipt,
      }

      if (editExpense) {
        await expensesApi.update(editExpense.id, payload)
        toast.success('Expense updated successfully')
      } else {
        await expensesApi.create(payload)
        toast.success('Expense added successfully')
      }
      await fetchExpenses({ ...filters, search: debouncedSearch })
      handleCloseDrawer()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save expense')
    }
  }

  const handleDelete = async () => {
    if (deleteConfirm) {
      try {
        await expensesApi.remove(deleteConfirm.id)
        await fetchExpenses({ ...filters, search: debouncedSearch })
        toast.success('Expense deleted successfully')
        setDeleteConfirm(null)
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to delete expense')
      }
    }
  }

  const renderActions = (row) => (
    <GridActions>
      <IconButton size="small" color="info" onClick={() => setViewExpense(row.expense)} title="View">
        <Eye size={15} />
      </IconButton>
      <IconButton size="small" onClick={() => handleOpenDrawer(row.expense)} title="Edit">
        <Pencil size={15} />
      </IconButton>
      <IconButton size="small" color="error" onClick={() => setDeleteConfirm(row.expense)} title="Delete">
        <Trash2 size={15} />
      </IconButton>
    </GridActions>
  )

  const compactColumns = useMemo(() => [
    { field: 'type', headerName: 'Type', flex: 1, minWidth: 100 },
    {
      field: 'amount',
      headerName: 'Amount',
      width: 90,
      valueFormatter: (v) => formatCurrency(v),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 72,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => renderActions(row),
    },
  ], [])

  const columns = [
    { field: 'type', headerName: 'Type', flex: 1, minWidth: 130 },
    { field: 'date', headerName: 'Date', flex: 1, minWidth: 130, valueFormatter: (v) => formatDate(v) },
    { field: 'amount', headerName: 'Amount', flex: 1, minWidth: 120, valueFormatter: (v) => formatCurrency(v) },
    { field: 'description', headerName: 'Description', flex: 1, minWidth: 200 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5} onClick={(e) => e.stopPropagation()}>
          <IconButton size="small" color="info" onClick={() => setViewExpense(row.expense)} title="View">
            <Eye size={16} />
          </IconButton>
          <IconButton size="small" onClick={() => handleOpenDrawer(row.expense)} title="Edit">
            <Pencil size={16} />
          </IconButton>
          <IconButton size="small" color="error" onClick={() => setDeleteConfirm(row.expense)} title="Delete">
            <Trash2 size={16} />
          </IconButton>
        </Stack>
      ),
    },
  ]

  const filterKey = `${filters.fromDate}|${filters.toDate}|${debouncedSearch}`

  const totalBox = (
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
      }}
    >
      <Typography variant="caption" sx={{ color: '#64748b', lineHeight: 1.2, fontSize: '0.6875rem' }}>
        Total ({totalRecords})
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, color: '#0f172a', lineHeight: 1.3, fontSize: '0.8125rem' }}>
        {formatCurrency(totalAmount)}
      </Typography>
    </Box>
  )

  return (
    <PageTransition className="page-container">
      <div className="flex flex-col gap-4">
      <FilterSection>
  {/* Mobile Layout */}
  <Box
    sx={{
      display: { xs: 'flex', lg: 'none' },
      flexDirection: 'column',
      gap: 2,
      width: '100%',
    }}
  >
    {/* Row 1 */}
    <Box sx={{ display: 'flex', gap: 2 }}>
      <DatePickerField
        label="From "
        value={filters.fromDate}
        onChange={(fromDate) => updateFilters({ fromDate })}
        sx={{ ...expenseFilterFieldSx, flex: 1 }}
      />

      <DatePickerField
        label="To "
        value={filters.toDate}
        onChange={(toDate) => updateFilters({ toDate })}
        sx={{ ...expenseFilterFieldSx, flex: 1 }}
      />
    </Box>

    {/* Row 2 */}
    <Box sx={{ display: 'flex', gap: 2 }}>
      <TextField
        label="Search"
        placeholder="Search..."
        value={filters.search}
        onChange={(e) => updateFilters({ search: e.target.value })}
        size="small"
        sx={{ ...expenseFilterFieldSx, flex: 1 }}
      />

      <Button
        variant="outlined"
        startIcon={downloading ? <CircularProgress size={10} /> : <Download size={16} />}
        onClick={handleDownloadPdf}
        disabled={downloading || loading}
        sx={{
          flex: 1,
          height: 45,
          whiteSpace: 'nowrap',
        }}
       
      >
         PDF
      </Button>
    </Box>

    {/* Row 3 */}
    <Box sx={{ display: 'flex', gap: 2 }}>
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          px: 2,
          border: '1px solid #e2e8f0',
          borderRadius: 1,
          bgcolor: '#f8fafc',
          minHeight: 44,
        }}
      >
        <Typography variant="caption">
          Total ({totalRecords})
        </Typography>

        <Typography fontWeight={600}>
          {formatCurrency(totalAmount)}
        </Typography>
      </Box>

      <Button
        variant="contained"
        startIcon={<Plus size={18} />}
        onClick={() => handleOpenDrawer()}
        sx={{
          flex: 1,
          ...toolbarButtonSx,
        }}
      >
        Add
      </Button>
    </Box>
  </Box>

  {/* Desktop Layout */}
  <Box
    sx={{
      display: { xs: 'none', lg: 'flex' },
      alignItems: 'center',
      gap: 2,
      width: '100%',
      flexWrap: 'nowrap',
    }}
  >
    <DatePickerField
      label="From Date"
      value={filters.fromDate}
      onChange={(fromDate) => updateFilters({ fromDate })}
      sx={expenseFilterFieldSx}
    />

    <DatePickerField
      label="To Date"
      value={filters.toDate}
      onChange={(toDate) => updateFilters({ toDate })}
      sx={expenseFilterFieldSx}
    />

    <TextField
      label="Search"
      placeholder="Search type, description..."
      value={filters.search}
      onChange={(e) => updateFilters({ search: e.target.value })}
      size="small"
      sx={{ ...expenseFilterFieldSx, minWidth: 200 }}
    />

    <Button
      variant="outlined"
      startIcon={downloading ? <CircularProgress size={16} /> : <Download size={16} />}
      onClick={handleDownloadPdf}
      disabled={downloading || loading}
      sx={{ height: 44 }}
    >
      Download PDF
    </Button>

    {totalBox}
  </Box>
</FilterSection>

        <PageToolbar
          sx={{ display: { xs: 'none', lg: 'flex' } }}
          action={(
            <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => handleOpenDrawer()} sx={toolbarButtonSx}>
              Add Expense
            </Button>
          )}
        />

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <MuiDataGrid
            rows={tableRows}
            columns={columns}
            compactColumns={compactColumns}
            noHorizontalScroll
            onRowClick={(row) => setViewExpense(row.expense)}
            filterKey={filterKey}
          />
        )}
      </div>

      <RightDrawer
        open={drawerOpen}
        onClose={handleCloseDrawer}
        title={editExpense ? 'Edit Expense' : 'Add Expense'}
        variant="income"
        footer={
          <>
            <Button onClick={handleCloseDrawer} sx={{ height: 44 }}>Cancel</Button>
            <Button variant="contained" onClick={handleSave} sx={primaryButtonSx}>
              {editExpense ? 'Update' : 'Add'}
            </Button>
          </>
        }
      >
        <DrawerFormStack>
          <TextField
            label="Expense Type"
            value={form.type}
            onChange={(e) => updateForm({ type: e.target.value })}
            onBlur={() => touchField('type')}
            fullWidth
            required
            error={!!formErrors.type && touched.type}
            helperText={touched.type ? formErrors.type : ''}
            placeholder="e.g. Maintenance, Utilities..."
            sx={fieldSx}
          />

          <DatePickerField
            label="Date"
            value={form.date}
            onChange={(date) => updateForm({ date })}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                sx: fieldSx,
                error: !!formErrors.date && touched.date,
                helperText: touched.date ? formErrors.date : '',
                onBlur: () => touchField('date'),
              },
            }}
          />

          <TextField
            label="Amount"
            type="number"
            value={form.amount}
            onChange={(e) => updateForm({ amount: e.target.value })}
            onBlur={() => touchField('amount')}
            fullWidth
            required
            error={!!formErrors.amount && touched.amount}
            helperText={touched.amount ? formErrors.amount : ''}
            inputProps={{ step: '0.01', min: '0' }}
            sx={fieldSx}
          />

          <TextField
            label="Description"
            value={form.description}
            onChange={(e) => updateForm({ description: e.target.value })}
            fullWidth
            multiline
            rows={2}
            placeholder="Enter expense description..."
            sx={fieldSx}
          />
          <FileUpload
            label="Receipt"
            value={receiptFile}
            onChange={(value) => {
              setReceiptFile(value)
              if (touched.receipt) {
                const nextErrors = validateExpenseForm(form, value)
                setFormErrors((prev) => ({ ...prev, receipt: nextErrors.receipt }))
              }
            }}
            onBlur={() => touchField('receipt')}
            accept="image/*"
            required
            error={touched.receipt ? formErrors.receipt : ''}
          />
        </DrawerFormStack>
      </RightDrawer>

      <RightDrawer
        open={!!viewExpense}
        onClose={() => setViewExpense(null)}
        title="Expense Details"
        variant="view"
        compact
        footer={<Button onClick={() => setViewExpense(null)} sx={{ height: 44 }}>Close</Button>}
      >
        {viewExpense && (
          <DrawerFormStack>
            <Box sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 1, bgcolor: '#fafbfc' }}>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <strong>Type:</strong> {TYPE_LABELS[viewExpense.type] || viewExpense.type}
              </Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <strong>Date:</strong> {formatDate(viewExpense.date)}
              </Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <strong>Amount:</strong> {formatCurrency(viewExpense.amount)}
              </Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <strong>Description:</strong> {viewExpense.description || '—'}
              </Typography>
              {viewExpense.createdBy && (
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <strong>Created By:</strong> {viewExpense.createdBy}
                </Typography>
              )}
              {getImageSrc(viewExpense.receipt) ? (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    <strong>Receipt:</strong>
                  </Typography>
                  <Box
                    component="img"
                    src={getImageSrc(viewExpense.receipt)}
                    alt="Receipt"
                    sx={{
                      width: '100%',
                      maxHeight: 260,
                      objectFit: 'contain',
                      border: '1px solid #e2e8f0',
                      borderRadius: 1,
                      bgcolor: '#f8fafc',
                    }}
                  />
                </Box>
              ) : (
                <Typography variant="body2" sx={{ mt: 2 }}>
                  <strong>Receipt:</strong> —
                </Typography>
              )}
            </Box>
          </DrawerFormStack>
        )}
      </RightDrawer>

      <Dialog open={!!deleteConfirm} onClose={() => setDeleteConfirm(null)}>
        <DialogTitle>Delete Expense</DialogTitle>
        <DialogContent>
          <Typography variant="body2" className="my-4">
            Are you sure you want to delete this expense? This action cannot be undone.
          </Typography>
          <Stack direction="row" spacing={2} sx={{ mt: 3 }}>
            <Button variant="outlined" onClick={() => setDeleteConfirm(null)} fullWidth>
              Cancel
            </Button>
            <Button variant="contained" color="error" onClick={handleDelete} fullWidth>
              Delete
            </Button>
          </Stack>
        </DialogContent>
      </Dialog>
    </PageTransition>
  )
}

export default Expenses
