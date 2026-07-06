const { query } = require('../config/db')
const { formatDateOnly } = require('../utils/helpers')
const { parseListQuery, validateDateRange, buildPaginatedResult } = require('../utils/listQuery')

const INCOME_UNION_SQL = `
  SELECT
    bp.id AS id,
    DATE(bp.payment_date) AS record_date,
    bp.amount AS amount,
    CONCAT('Booking payment - ', b.customer_name, ' (Room ', b.room_number, ')') AS description,
    bp.payment_type AS category,
    NULL AS created_by_name,
    bp.payment_date AS sort_date
  FROM booking_payments bp
  INNER JOIN bookings b ON b.id = bp.booking_id
  WHERE bp.status = 'completed' AND bp.payment_date IS NOT NULL

  UNION ALL

  SELECT
    s.id AS id,
    s.payment_date AS record_date,
    s.amount AS amount,
    CONCAT('Monthly rent - ', COALESCE(mp.room_number, '—'), ' (', mp.month_label, ')') AS description,
    s.payment_mode AS category,
    NULL AS created_by_name,
    s.payment_date AS sort_date
  FROM monthly_payment_splits s
  INNER JOIN monthly_payments mp ON mp.id = s.monthly_payment_id
  WHERE s.payment_date IS NOT NULL

  UNION ALL

  SELECT
    CONCAT('ext-', b.id) AS id,
    DATE(b.extended_payment_date) AS record_date,
    b.extended_amount AS amount,
    CONCAT('Extended stay - ', b.customer_name, ' (Room ', b.room_number, ')') AS description,
    COALESCE(b.extended_payment_type, 'Cash') AS category,
    NULL AS created_by_name,
    DATE(b.extended_payment_date) AS sort_date
  FROM bookings b
  WHERE b.extended_amount > 0
    AND b.extended_status = 'completed'
    AND b.extended_payment_date IS NOT NULL
`

const SORT_COLUMNS = {
  date: 'record_date',
  amount: 'amount',
  category: 'category',
  description: 'description',
}

const mapIncomeRow = (row) => ({
  id: row.id,
  date: formatDateOnly(row.record_date),
  description: row.description || '—',
  category: row.category || '—',
  amount: Number(row.amount) || 0,
  // createdBy: row.created_by_name || null,
})

const buildIncomeFilters = ({ search, fromDate, toDate, date, view } = {}) => {
  const clauses = []
  const params = []

  if (fromDate) {
    clauses.push('record_date >= ?')
    params.push(fromDate)
  }
  if (toDate) {
    clauses.push('record_date <= ?')
    params.push(toDate)
  }
  if (date) {
    if (view === 'month') {
      clauses.push("DATE_FORMAT(record_date, '%Y-%m') = DATE_FORMAT(?, '%Y-%m')")
    } else {
      clauses.push('record_date = ?')
    }
    params.push(date)
  }
  if (search) {
    const q = `%${search}%`
    clauses.push('(description LIKE ? OR category LIKE ? OR CAST(amount AS CHAR) LIKE ?)')
    params.push(q, q, q)
  }

  return { whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params }
}

const listIncome = async (queryParams = {}) => {
  const params = parseListQuery(queryParams)
  validateDateRange(params.fromDate, params.toDate)

  const { whereSql, params: filterParams } = buildIncomeFilters(params)
  const sortColumn = SORT_COLUMNS[params.sortBy] || SORT_COLUMNS.date
  const offset = (params.page - 1) * params.limit

  const baseSql = `SELECT * FROM (${INCOME_UNION_SQL}) AS income_records ${whereSql}`

  const [[countRow]] = await query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(amount), 0) AS totalAmount FROM (${INCOME_UNION_SQL}) AS income_records ${whereSql}`,
    filterParams,
  )

  const [rows] = await query(
    `${baseSql} ORDER BY ${sortColumn} ${params.sortOrder}, sort_date ${params.sortOrder} LIMIT ? OFFSET ?`,
    [...filterParams, params.limit, offset],
  )

  return buildPaginatedResult({
    list: rows.map(mapIncomeRow),
    total: Number(countRow.total) || 0,
    totalAmount: Number(countRow.totalAmount) || 0,
    page: params.page,
    limit: params.limit,
  })
}

const listIncomeForExport = async (queryParams = {}) => {
  const params = parseListQuery({ ...queryParams, page: 1, limit: 500 })
  validateDateRange(params.fromDate, params.toDate)

  const { whereSql, params: filterParams } = buildIncomeFilters(params)
  const sortColumn = SORT_COLUMNS[params.sortBy] || SORT_COLUMNS.date

  const [rows] = await query(
    `SELECT * FROM (${INCOME_UNION_SQL}) AS income_records ${whereSql}
     ORDER BY ${sortColumn} ${params.sortOrder}, sort_date ${params.sortOrder}`,
    filterParams,
  )

  const totalAmount = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)

  return {
    list: rows.map(mapIncomeRow),
    total: rows.length,
    totalAmount,
  }
}

const getTotalIncome = async () => {
  const [[row]] = await query(`
    SELECT COALESCE(SUM(amount), 0) AS total FROM (
      ${INCOME_UNION_SQL}
    ) AS income_records
  `)
  return Number(row.total) || 0
}

module.exports = {
  listIncome,
  listIncomeForExport,
  getTotalIncome,
  mapIncomeRow,
}
