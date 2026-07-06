const incomeService = require('../services/incomeService')
const settingsService = require('../services/settingsService')
const { asyncHandler } = require('../utils/helpers')
const { parseListQuery, validateDateRange, formatDateRangeLabel } = require('../utils/listQuery')
const { generateReportPdf, formatCurrency } = require('../utils/pdfReport')

const list = asyncHandler(async (req, res) => {
  const data = await incomeService.listIncome(req.query)
  res.status(200).json({ success: true, data })
})

const downloadPdf = asyncHandler(async (req, res) => {
  const params = parseListQuery(req.query)
  validateDateRange(params.fromDate, params.toDate)

  const [{ list, total, totalAmount }, settings] = await Promise.all([
    incomeService.listIncomeForExport(req.query),
    settingsService.getSettings(),
  ])

  const pdfBuffer = await generateReportPdf({
    companyName: settings.hotelName,
    title: 'Income Report',
    dateRangeLabel: formatDateRangeLabel(params.fromDate, params.toDate),
    columns: [
      { key: 'serial', label: 'Serial No', width: 45 },
      { key: 'date', label: 'Date', width: 70 },
      { key: 'description', label: 'Description', width: 170 },
      { key: 'category', label: 'Category', width: 70 },
      { key: 'amount', label: 'Amount', width: 70 },
      // { key: 'createdBy', label: 'Created By', width: 80 },
    ],
    rows: list.map((row, index) => ({
      serial: index + 1,
      date: row.date || '—',
      description: row.description || '—',
      category: row.category || '—',
      amount: formatCurrency(row.amount),
      // createdBy: row.createdBy || '—',
    })),
    totalRecords: total,
    totalAmount,
  })

  const filename = `income-report-${new Date().toISOString().split('T')[0]}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename=${filename}`)
  res.send(pdfBuffer)
})

module.exports = {
  list,
  downloadPdf,
}
