
const { query, getConnection } = require('../config/db')
const { generateId, getMonthYearLabel } = require('../utils/helpers')
const { validateCustomerIdentity } = require('../utils/validators')
const {
  computePaymentStatus,
  validateSplitPayments,
  parseMonthYear,
} = require('../utils/monthlyPaymentUtils')
const getSplitLabel = (notes) => {
  const n = (notes || '').toLowerCase()
  if (n.includes('advance') || n.includes('security')) return 'Advance'
  if (n.includes('rent')) return 'Rent'
  return 'Rent'
}

const mapSplit = (row) => ({
  id: row.id,
  amount: Number(row.amount),
  paymentMode: row.payment_mode,
  transactionId: row.transaction_id || '',
  paymentDate: row.payment_date,
  notes: row.notes || '',
  paymentLabel: getSplitLabel(row.notes),
})

const isAdvanceOnlySplit = (splits) =>
  splits.length > 0 && splits.every((s) => (s.notes || '').toLowerCase().includes('advance'))

const resolveLastPaidRentMonth = (paymentHistory, splitsByPayment = {}) => {
  for (const p of paymentHistory) {
    const splits = splitsByPayment[p.id] || []
    if (isAdvanceOnlySplit(splits)) continue
    const rent = Number(p.monthly_rent)
    const paid = Number(p.amount_paid ?? 0)
    if (p.status === 'paid' && paid >= rent) {
      return p.month_label
    }
  }
  return null
}

const mapPaymentRecord = (row, splits = []) => {
  const totalRent = Number(row.monthly_rent)
  const totalPaid = Number(row.amount_paid ?? 0)
  const balanceAmount = Math.max(0, totalRent - totalPaid)
  const { month, year } = parseMonthYear(row.month_label)

  return {
    id: row.id,
    tenantId: row.tenant_id,
    customerId: row.customer_id,
    bookingId: row.booking_id,
    roomNumber: row.room_number,
    month: row.month_label,
    monthNum: month,
    year,
    totalRent,
    totalPaid,
    balanceAmount,
    paymentStatus: row.status || computePaymentStatus(totalRent, totalPaid),
    dueDate: row.due_date,
    paidDate: row.payment_date,
    payments: splits.map(mapSplit),
  }
}

const sumAdvanceFromSplits = (history, splitsByPayment) => {
  let total = 0
  for (const p of history) {
    for (const s of splitsByPayment[p.id] || []) {
      const notes = (s.notes || '').toLowerCase()
      if (notes.includes('advance') || notes.includes('security')) {
        total += Number(s.amount || 0)
      }
    }
  }
  return total
}

const mapTenant = (row, paymentHistory = [], splitsByPayment = {}) => {
  const advanceFromSplits = sumAdvanceFromSplits(paymentHistory, splitsByPayment)
  const advancePaid = Number(row.security_deposit ?? 0) || advanceFromSplits

  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    phone: row.phone || '',
    roomNumber: row.room_number,
    bedId: row.bed_id,
    monthlyRent: Number(row.monthly_rent),
    dueDay: row.due_day,
    advancePaid,
    securityDeposit: advancePaid,
    lastPaidMonth: resolveLastPaidRentMonth(paymentHistory, splitsByPayment),
    status: row.status,
    paymentHistory: paymentHistory.map((p) => mapPaymentRecord(p, splitsByPayment[p.id] || [])),
    
    shifts: row.shifts || [],
  }
}
// const mapTenant = (row, paymentHistory = [], splitsByPayment = {}) => ({
//   id: row.id,
//   customerId: row.customer_id,
//   customerName: row.customer_name,
//   phone: row.phone || '',
//   roomNumber: row.room_number,
//   bedId: row.bed_id,
//   monthlyRent: Number(row.monthly_rent),
//   dueDay: row.due_day,
//   lastPaidMonth: resolveLastPaidRentMonth(paymentHistory, splitsByPayment),
//   status: row.status,
//   paymentHistory: paymentHistory.map((p) => mapPaymentRecord(p, splitsByPayment[p.id] || [])),
// })

const loadSplitsForPayments = async (paymentIds) => {
  if (!paymentIds.length) return {}
  const placeholders = paymentIds.map(() => '?').join(',')
  const [rows] = await query(
    `SELECT * FROM monthly_payment_splits WHERE monthly_payment_id IN (${placeholders}) ORDER BY payment_date, created_at`,
    paymentIds,
  )
  return rows.reduce((acc, row) => {
    const pid = row.monthly_payment_id
    if (!acc[pid]) acc[pid] = []
    acc[pid].push(row)
    return acc
  }, {})
}

const loadTenantHistory = async (tenantId) => {
  const [history] = await query(
    'SELECT * FROM monthly_payments WHERE tenant_id = ? ORDER BY due_date DESC',
    [tenantId],
  )
  // const splitsByPayment = await loadSplitsForPayments(history.map((h) => h.id))
  // return { history, splitsByPayment }
  const splitsByPayment = await loadSplitsForPayments(history.map((h) => h.id))

const [shifts] = await query(
  'SELECT * FROM monthly_tenant_shifts WHERE tenant_id = ? ORDER BY shift_date DESC, created_at DESC',
  [tenantId],
)

return { history, splitsByPayment, shifts }
}

const syncTenantStatus = async (tenantId) => {
  const [tenantRows] = await query(
  `SELECT *
   FROM monthly_tenants
   WHERE customer_id = ?
   ORDER BY created_at DESC
   LIMIT 1`,
  [customerId],
)

const tenantRow = tenantRows[0]


  // const [tenantRows] = await query(
  //   'SELECT * FROM monthly_tenants WHERE id = ?',
  //   [tenantId],
  // )
  // const tenant = tenantRows[0]

  if (!tenant) return

  const currentStatus = String(tenant.status || '').toLowerCase()

  // Never overwrite final statuses.
  if (currentStatus === 'checked-out' || currentStatus === 'deleted') {
    return
  }

  const [history] = await query(
    `SELECT *
     FROM monthly_payments
     WHERE tenant_id = ?
     ORDER BY due_date DESC`,
    [tenantId],
  )

  const hasPartial = history.some(
    (record) => record.status === 'partial',
  )

  const hasPending = history.some(
    (record) => record.status === 'pending',
  )

  let status = 'paid'

  if (hasPartial) {
    status = 'partial'
  } else if (hasPending) {
    status = 'pending'
  }

  const splitsByPayment = await loadSplitsForPayments(
    history.map((record) => record.id),
  )

  const lastPaidMonth = resolveLastPaidRentMonth(
    history,
    splitsByPayment,
  )

  await query(
    `UPDATE monthly_tenants
     SET status = ?, last_paid_month = ?
     WHERE id = ?
       AND status NOT IN ('checked-out', 'deleted')`,
    [status, lastPaidMonth, tenantId],
  )
}
// const syncTenantStatus = async (tenantId) => {
//   const [history] = await query(
//     'SELECT * FROM monthly_payments WHERE tenant_id = ? ORDER BY due_date DESC',
//     [tenantId],
//   )
//   const [tenantRows] = await query('SELECT * FROM monthly_tenants WHERE id = ?', [tenantId])
//   if (!tenantRows[0]) return

//   const hasPartial = history.some((r) => r.status === 'partial')
//   const hasPending = history.some((r) => r.status === 'pending')

//   let status = 'paid'
//   if (hasPartial) status = 'partial'
//   else if (hasPending) status = 'pending'

//   const splitsByPayment = await loadSplitsForPayments(history.map((h) => h.id))
//   const lastPaidMonth = resolveLastPaidRentMonth(history, splitsByPayment)

//   await query(
//     'UPDATE monthly_tenants SET status=?, last_paid_month=? WHERE id=?',
//     [status, lastPaidMonth, tenantId],
//   )
// }

// const listTenants = async ({ status } = {}) => {
//   // let sql = `SELECT t.*, c.phone FROM monthly_tenants t
//   let sql = `SELECT t.*, c.phone, c.security_deposit FROM monthly_tenants t
//     LEFT JOIN customers c ON c.id = t.customer_id WHERE 1=1`
//   const params = []

//   if (status) {
//   sql += ' AND t.status = ?'
//   params.push(status)
// } else {
//   sql += ' AND t.status != "checked-out"'
// }
//   // if (status) { sql += ' AND t.status = ?'; params.push(status) }

//   sql += ' ORDER BY t.customer_name'
//   const [rows] = await query(sql, params)

//   return Promise.all(rows.map(async (row) => {
//     // const { history, splitsByPayment } = await loadTenantHistory(row.id)
//     // return mapTenant(row, history, splitsByPayment)
//     const { history, splitsByPayment, shifts } = await loadTenantHistory(row.id)
// return mapTenant({ ...row, shifts }, history, splitsByPayment)
//   }))
// }
// const listTenants = async ({ status } = {}) => {
//   let sql = `
//     SELECT
//       t.*,
//       c.phone,
//       c.security_deposit
//     FROM monthly_tenants t
//     LEFT JOIN customers c ON c.id = t.customer_id
//     WHERE 1 = 1
//   `

//   const params = []

//   if (status) {
//     sql += ' AND t.status = ?'
//     params.push(status)
//   } else {
//     sql += `
//       AND (
//         t.status IS NULL
//         OR t.status NOT IN ('checked-out', 'deleted')
//       )
//     `
//   }

//   sql += ' ORDER BY t.created_at DESC'

//   const [rows] = await query(sql, params)

//   return Promise.all(
//     rows.map(async (row) => {
//       const {
//         history,
//         splitsByPayment,
//         shifts,
//       } = await loadTenantHistory(row.id)

//       return mapTenant(
//         {
//           ...row,
//           shifts,
//         },
//         history,
//         splitsByPayment,
//       )
//     }),
//   )
// }
const listTenants = async ({ status } = {}) => {
  let sql = `
    SELECT
      t.*,
      c.phone,
      c.security_deposit,
      c.status AS customer_status
    FROM monthly_tenants t
    LEFT JOIN customers c
      ON c.id = t.customer_id
    WHERE 1 = 1
      AND (
        c.status IS NULL
        OR c.status NOT IN ('checked-out', 'deleted')
      )
  `

  const params = []

  if (status) {
    sql += ' AND t.status = ?'
    params.push(status)
  } else {
    sql += `
      AND (
        t.status IS NULL
        OR t.status NOT IN ('checked-out', 'deleted')
      )
    `
  }

  sql += ' ORDER BY t.created_at DESC'

  const [rows] = await query(sql, params)

  return Promise.all(
    rows.map(async (row) => {
      const {
        history,
        splitsByPayment,
        shifts,
      } = await loadTenantHistory(row.id)

      return mapTenant(
        {
          ...row,
          shifts,
        },
        history,
        splitsByPayment,
      )
    }),
  )
}


const getTenant = async (tenantId) => {
  const [rows] = await query(
    // `SELECT t.*, c.phone FROM monthly_tenants t

    `SELECT t.*, c.phone, c.security_deposit FROM monthly_tenants t
     LEFT JOIN customers c ON c.id = t.customer_id WHERE t.id = ?`,
    [tenantId],
  )
  if (!rows[0]) throw Object.assign(new Error('Tenant not found'), { status: 404 })
  // const { history, splitsByPayment } = await loadTenantHistory(tenantId)
  // return mapTenant(rows[0], history, splitsByPayment)
  const { history, splitsByPayment, shifts } = await loadTenantHistory(tenantId)
return mapTenant({ ...rows[0], shifts }, history, splitsByPayment)
}

const listDues = async ({ status, search } = {}) => {
  // let sql = `
  //   SELECT mp.*, t.customer_name, t.monthly_rent AS tenant_rent, c.phone
  //   FROM monthly_payments mp
  //   JOIN monthly_tenants t ON t.id = mp.tenant_id
  //   LEFT JOIN customers c ON c.id = mp.customer_id
  //   WHERE 1=1`
  let sql = `
  SELECT
    mp.*,
    t.customer_name,
    t.monthly_rent AS tenant_rent,
    c.phone
  FROM monthly_payments mp
  JOIN monthly_tenants t
    ON t.id = mp.tenant_id
  LEFT JOIN customers c
    ON c.id = mp.customer_id
  WHERE (
    t.status IS NULL
    OR t.status NOT IN (
      'checked-out',
      'deleted'
    )
  )`
  const params = []

  if (status) {
    sql += ' AND mp.status = ?'
    params.push(status)
  }

  if (search) {
    const q = `%${search}%`
    sql += ' AND (t.customer_name LIKE ? OR mp.room_number LIKE ? OR c.phone LIKE ?)'
    params.push(q, q, q)
  }

  sql += ' ORDER BY mp.due_date DESC, t.customer_name'

  const [rows] = await query(sql, params)
  const splitsByPayment = await loadSplitsForPayments(rows.map((r) => r.id))

  return rows.map((row) => ({
    ...mapPaymentRecord(row, splitsByPayment[row.id] || []),
    customerName: row.customer_name,
    phone: row.phone || '',
  }))
}

const addSplitPayment = async (tenantId, { month, payments, paymentStatus: forcedStatus }) => {
  const conn = await getConnection()
  try {
    await conn.beginTransaction()

    const [tenants] = await conn.execute('SELECT * FROM monthly_tenants WHERE id = ? FOR UPDATE', [tenantId])
    
    const tenant = tenants[0]
    if (!tenant) throw Object.assign(new Error('Tenant not found'), { status: 404 })

    
    const tenantStatus = String(
  tenant.status || '',
).toLowerCase()

if (
  tenantStatus === 'checked-out'
  || tenantStatus === 'deleted'
) {
  throw Object.assign(
    new Error('Cannot add payment to a checked-out tenant'),
    { status: 400 },
  )
}
    // const tenant = tenants[0]
    // if (!tenant) throw Object.assign(new Error('Tenant not found'), { status: 404 })

    const monthLabel = month || getMonthYearLabel()
    const [existingRows] = await conn.execute(
      'SELECT * FROM monthly_payments WHERE tenant_id = ? AND month_label = ? FOR UPDATE',
      [tenantId, monthLabel],
    )

    let record = existingRows[0]
    const totalRent = Number(tenant.monthly_rent)

    if (!record) {
      const paymentId = generateId('mpay')
      const dueDateObj = new Date()
      dueDateObj.setDate(tenant.due_day || 1)
      const dueDate = dueDateObj.toISOString().split('T')[0]
      await conn.execute(
        `INSERT INTO monthly_payments (id, tenant_id, customer_id, booking_id, room_number, month_label, monthly_rent, due_date, amount_paid, pending_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending')`,
        [
          paymentId, tenantId, tenant.customer_id, tenant.booking_id,
          tenant.room_number, monthLabel, totalRent, dueDate, totalRent,
        ],
      )
      const [newRows] = await conn.execute(
        'SELECT * FROM monthly_payments WHERE id = ?',
        [paymentId],
      )
      record = newRows[0]
    }

    const currentPaid = Number(record.amount_paid ?? 0)
    const balanceRemaining = Math.max(0, totalRent - currentPaid)
    validateSplitPayments(payments, balanceRemaining)

    let batchTotal = 0
    let latestDate = record.payment_date

    for (const p of payments) {
      const amount = Number(p.amount)
      batchTotal += amount
      const payDate = p.paymentDate || new Date().toISOString().split('T')[0]
      if (!latestDate || payDate > latestDate) latestDate = payDate

      await conn.execute(
        `INSERT INTO monthly_payment_splits (id, monthly_payment_id, amount, payment_mode, transaction_id, payment_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId('split'), record.id, amount, p.paymentMode || 'Cash',
          p.transactionId || null, payDate, p.notes || null,
        ],
      )
    }

    const newTotalPaid = currentPaid + batchTotal
    const newBalance = Math.max(0, totalRent - newTotalPaid)
    const computedStatus = computePaymentStatus(totalRent, newTotalPaid)
    const newStatus = forcedStatus === 'paid'
      ? 'paid'
      : forcedStatus === 'pending'
        ? (newTotalPaid > 0 ? 'partial' : 'pending')
        : computedStatus

    await conn.execute(
      `UPDATE monthly_payments SET amount_paid=?, pending_amount=?, status=?, payment_date=?, payment_mode=?
       WHERE id=?`,
      [newTotalPaid, newBalance, newStatus, latestDate, payments[payments.length - 1]?.paymentMode || 'Cash', record.id],
    )

    if (newStatus === 'paid') {
  await conn.execute(
    `UPDATE monthly_tenants
     SET
       last_paid_month = ?,
       status = 'paid'
     WHERE id = ?
       AND status NOT IN (
         'checked-out',
         'deleted'
       )`,
    [monthLabel, tenantId],
  )
} else if (newStatus === 'partial') {
  await conn.execute(
    `UPDATE monthly_tenants
     SET status = 'partial'
     WHERE id = ?
       AND status NOT IN (
         'checked-out',
         'deleted'
       )`,
    [tenantId],
  )
} else {
  await conn.execute(
    `UPDATE monthly_tenants
     SET status = 'pending'
     WHERE id = ?
       AND status NOT IN (
         'checked-out',
         'deleted'
       )`,
    [tenantId],
  )
}
    // if (newStatus === 'paid') {
    //   await conn.execute(
    //     'UPDATE monthly_tenants SET last_paid_month=?, status="paid" WHERE id=?',
    //     [monthLabel, tenantId],
    //   )
    // } else if (newStatus === 'partial') {
    //   await conn.execute('UPDATE monthly_tenants SET status="partial" WHERE id=?', [tenantId])
    // } else {
    //   await conn.execute('UPDATE monthly_tenants SET status="pending" WHERE id=?', [tenantId])
    // }

    await conn.commit()
    return getTenant(tenantId)
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

/** @deprecated — use addSplitPayment */
const markTenantPaid = async (tenantId, body) => {
  if (body.payments?.length) {
    return addSplitPayment(tenantId, { month: body.month, payments: body.payments })
  }
  return addSplitPayment(tenantId, {
    month: body.month,
    payments: [{
      amount: body.amount,
      paymentMode: body.paymentMode || 'Cash',
      transactionId: body.transactionId,
      paymentDate: body.paidDate,
      notes: body.notes,
    }],
  })
}

const getCollectionSummary = async ({ month, year } = {}) => {
  const now = new Date()
  const targetMonth = month || now.getMonth() + 1
  const targetYear = year || now.getFullYear()
  const monthLabel = new Date(targetYear, targetMonth - 1, 1)
    .toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

  // const [rentRows] = await query(
  //   'SELECT COUNT(*) AS tenants, COALESCE(SUM(monthly_rent), 0) AS expected FROM monthly_tenants',
  // )
  const [rentRows] = await query(
  `SELECT
     COUNT(*) AS tenants,
     COALESCE(SUM(monthly_rent), 0) AS expected
   FROM monthly_tenants
   WHERE status IS NULL
      OR status NOT IN (
        'checked-out',
        'deleted'
      )`,
)
  const [monthRows] = await query(
    `SELECT
       COALESCE(SUM(monthly_rent), 0) AS expectedRent,
       COALESCE(SUM(amount_paid), 0) AS collectedRent,
       COALESCE(SUM(CASE WHEN status = 'pending' THEN pending_amount ELSE 0 END), 0) AS pendingAmount,
       COALESCE(SUM(CASE WHEN status = 'partial' THEN pending_amount ELSE 0 END), 0) AS partialAmount
     FROM monthly_payments WHERE month_label = ?`,
    [monthLabel],
  )
  const [bedRows] = await query(
    `SELECT
       COUNT(*) AS totalBeds,
       SUM(status = 'occupied') AS occupiedBeds,
       SUM(status = 'vacant') AS vacantBeds
     FROM beds`,
  )

  const expected = Number(monthRows[0]?.expectedRent) || Number(rentRows[0]?.expected) || 0
  const collected = Number(monthRows[0]?.collectedRent) || 0
  const totalBeds = Number(bedRows[0]?.totalBeds) || 0
  const occupied = Number(bedRows[0]?.occupiedBeds) || 0

  return {
    month: monthLabel,
    monthNum: targetMonth,
    year: targetYear,
    expectedRent: expected,
    collectedRent: collected,
    pendingAmount: Number(monthRows[0]?.pendingAmount) || 0,
    partialAmount: Number(monthRows[0]?.partialAmount) || 0,
    totalTenants: Number(rentRows[0]?.tenants) || 0,
    occupancy: totalBeds ? Math.round((occupied / totalBeds) * 100) : 0,
    occupiedBeds: occupied,
    vacantBeds: Number(bedRows[0]?.vacantBeds) || 0,
    totalBeds,
  }
}

const createTenant = async (data) => {
  validateCustomerIdentity({ ...data, name: data.customerName || data.name }, { requireImages: true })

  const conn = await getConnection()
  try {
    await conn.beginTransaction()

    const [beds] = await conn.execute('SELECT * FROM beds WHERE id = ? FOR UPDATE', [data.bedId])
    const bed = beds[0]
    if (!bed || bed.status !== 'vacant') {
      throw Object.assign(new Error('Selected bed is not available'), { status: 400 })
    }

    const customerId = generateId('cust')
    const tenantId = generateId('mp')
    const customerName = data.customerName || data.name
    const checkInDate = (data.checkInDateTime || '').split(/[T ]/)[0] || new Date().toISOString().split('T')[0]
    const monthlyRent = Number(data.monthlyRent) || 0
    const advancePaid = Number(data.advancePaid) || 0
    const dueDay = Number(data.dueDay) || 1

    if (!customerName || !monthlyRent) {
      throw Object.assign(new Error('Customer name and monthly rent are required'), { status: 400 })
    }

    await conn.execute(
      `INSERT INTO customers (id, name, phone, email, address, city, state, aadhaar, pan,
        photo_url, aadhaar_doc_url, aadhaar_front_url, aadhaar_back_url, pan_doc_url, driving_license_url, notes,
        status, room_id, bed_id, room_number, bed_number, floor_number, check_in_date, check_in_datetime,
        stay_type, security_deposit, monthly_rent, due_day, joining_date)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        customerId, customerName, data.phone, data.email || null, data.address, data.city, data.state,
        data.aadhaar, data.pan, data.photo || null, data.aadhaarDoc || null,
        data.aadhaarFront || data.aadhaarDoc || null, data.aadhaarBack || null,
        data.panDoc || null, data.drivingLicense || null, data.notes || null,
        'checked-in', bed.room_id, bed.id, bed.room_number, bed.bed_number, bed.floor_number,
        checkInDate, data.checkInDateTime || null, 'Monthly', advancePaid, monthlyRent, dueDay, checkInDate,
      ],
    )

    await conn.execute(
      `INSERT INTO monthly_tenants (id, customer_id, customer_name, room_number, bed_id, monthly_rent, due_day, status, booking_id)
       VALUES (?,?,?,?,?,?,?,?, NULL)`,
      [tenantId, customerId, customerName, bed.room_number, data.bedId, monthlyRent, dueDay, 'pending'],
    )

    const monthLabel = getMonthYearLabel()
    const dueDateObj = new Date()
    dueDateObj.setDate(dueDay)
    const dueDate = dueDateObj.toISOString().split('T')[0]
    const paymentId = generateId('mpay')

    await conn.execute(
      `INSERT INTO monthly_payments (id, tenant_id, customer_id, room_number, month_label, monthly_rent, due_date, amount_paid, pending_amount, payment_mode, payment_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId, tenantId, customerId, bed.room_number, monthLabel, monthlyRent, dueDate,
        0, monthlyRent, null, null, 'pending',
      ],
    )

    if (advancePaid > 0) {
      await conn.execute(
        `INSERT INTO monthly_payment_splits (id, monthly_payment_id, amount, payment_mode, transaction_id, payment_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId('split'),
          paymentId,
          advancePaid,
          data.paymentType || 'Cash',
          null,
          data.paymentDate || checkInDate,
          'Advance / Security Deposit',
        ],
      )
    }

    await conn.execute('UPDATE beds SET status="occupied", customer_id=? WHERE id=?', [customerId, bed.id])
    await conn.commit()
    return getTenant(tenantId)
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}


const deleteTenant = async (tenantId) => {
  const conn = await getConnection()

  try {
    await conn.beginTransaction()

    const [tenants] = await conn.execute(
      `SELECT *
       FROM monthly_tenants
       WHERE id = ?
       FOR UPDATE`,
      [tenantId],
    )

    const tenant = tenants[0]

    if (!tenant) {
      throw Object.assign(
        new Error('Tenant not found'),
        { status: 404 },
      )
    }

    const currentStatus = String(
      tenant.status || '',
    ).toLowerCase()

    if (currentStatus === 'checked-out') {
      await conn.commit()

      return {
        id: tenantId,
        customerId: tenant.customer_id,
        status: 'checked-out',
        checkedOut: true,
      }
    }

    if (currentStatus === 'deleted') {
      await conn.commit()

      return {
        id: tenantId,
        customerId: tenant.customer_id,
        status: 'deleted',
        checkedOut: true,
      }
    }

    if (tenant.bed_id) {
      await conn.execute(
        `UPDATE beds
         SET
           status = 'vacant',
           customer_id = NULL
         WHERE id = ?`,
        [tenant.bed_id],
      )
    }

    const checkoutDate =
      new Date().toISOString().split('T')[0]

    if (tenant.customer_id) {
      await conn.execute(
        `UPDATE customers
         SET
           status = 'checked-out',
           check_out_date = ?,
           check_out_datetime = NOW(),
           room_id = NULL,
           bed_id = NULL
         WHERE id = ?`,
        [
          checkoutDate,
          tenant.customer_id,
        ],
      )
    }

    await conn.execute(
      `UPDATE monthly_tenants
       SET status = 'checked-out'
       WHERE id = ?`,
      [tenantId],
    )

    /*
     * IMPORTANT:
     * Never delete monthly_tenants,
     * monthly_payments or monthly_payment_splits.
     * Income history depends on these records.
     */

    await conn.commit()

    return {
      id: tenantId,
      customerId: tenant.customer_id,
      status: 'checked-out',
      checkedOut: true,
    }
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}
// const deleteTenant = async (tenantId) => {
//   const conn = await getConnection()
//   try {
//     await conn.beginTransaction()
//     const [tenants] = await conn.execute(
//   `SELECT *
//    FROM monthly_tenants
//    WHERE id = ?
//    FOR UPDATE`,
//   [tenantId],
// )
//     // const [tenants] = await conn.execute('SELECT * FROM monthly_tenants WHERE id = ?', [tenantId])
//     const tenant = tenants[0]
//     // if (!tenant) throw Object.assign(new Error('Tenant not found'), { status: 404 })
// if (!tenant) {
//   throw Object.assign(
//     new Error('Tenant not found'),
//     { status: 404 },
//   )
// }
// const tenantStatus = String(
//   tenant.status || '',
// ).toLowerCase()

// if (
//   tenantStatus === 'checked-out'
//   || tenantStatus === 'deleted'
// ) {
//   throw Object.assign(
//     new Error(
//       'Cannot add payment to a checked-out tenant',
//     ),
//     { status: 400 },
//   )
// }
//     if (tenant.bed_id) {
//       await conn.execute('UPDATE beds SET status="vacant", customer_id=NULL WHERE id=?', [tenant.bed_id])
//     }
//     if (tenant.customer_id) {
//       await conn.execute(
//         'UPDATE customers SET status="checked-out", check_out_date=?, check_out_datetime=NOW() WHERE id=?',
//         [new Date().toISOString().split('T')[0], tenant.customer_id],
//       )
      
//     }
//     await conn.execute(
//   'UPDATE monthly_tenants SET status="checked-out" WHERE id=?',
//   [tenantId],
// )
//     // await conn.execute('DELETE FROM monthly_tenants WHERE id = ?', [tenantId])
//     await conn.commit()
//     return true
//   } catch (err) {
//     await conn.rollback()
//     throw err
//   } finally {
//     conn.release()
//   }
// }

const listPending = async () => {
  await refreshPendingStatuses()
  return listDues({ status: 'pending' })
}

const listPaid = async () => listDues({ status: 'paid' })

const updateTenant = async (id, data) => {
  if (data.name || data.customerName || data.phone || data.aadhaar || data.pan) {
    validateCustomerIdentity({ ...data, name: data.customerName || data.name }, { requireImages: false })
  }

  const nullish = (v) => (v === undefined ? null : v)
  const conn = await getConnection()

  try {
    await conn.beginTransaction()

    const [existingRows] = await conn.execute('SELECT * FROM monthly_tenants WHERE id = ? FOR UPDATE', [id])
    const existing = existingRows[0]
    if (!existing) throw Object.assign(new Error('Tenant not found'), { status: 404 })

    let bedId = existing.bed_id
    let roomNumber = data.roomNumber ?? existing.room_number

    if (data.newBedId && data.newBedId !== existing.bed_id) {
      const [newBeds] = await conn.execute('SELECT * FROM beds WHERE id = ? FOR UPDATE', [data.newBedId])
      const newBed = newBeds[0]
      if (!newBed || newBed.status !== 'vacant') {
        throw Object.assign(new Error('Selected bed is not available'), { status: 400 })
      }

      const [oldBeds] = await conn.execute('SELECT * FROM beds WHERE id = ? FOR UPDATE', [existing.bed_id])
const oldBed = oldBeds[0] || {}

await conn.execute(
  `INSERT INTO monthly_tenant_shifts
   (id, tenant_id, old_room_number, old_bed_number, old_floor_number,
    new_room_number, new_bed_number, new_floor_number, shift_date)
   VALUES (?,?,?,?,?,?,?,?,?)`,
  [
    generateId('mshift'),
    id,
    oldBed.room_number ?? existing.room_number ?? null,
    oldBed.bed_number ?? null,
    oldBed.floor_number ?? null,
    newBed.room_number ?? null,
    newBed.bed_number ?? null,
    newBed.floor_number ?? null,
    data.shiftDate || new Date().toISOString().split('T')[0],
  ],
)
//       await conn.execute(
//   `INSERT INTO monthly_tenant_shifts
//    (id, tenant_id, old_room_number, old_bed_number, old_floor_number,
//     new_room_number, new_bed_number, new_floor_number, shift_date)
//    VALUES (?,?,?,?,?,?,?,?,?)`,
//   [
//     generateId('mshift'),
//     id,
//     existing.room_number,
//     existing.bed_number,
//     existing.floor_number,
//     newBed.room_number,
//     newBed.bed_number,
//     newBed.floor_number,
//     data.shiftDate || new Date().toISOString().split('T')[0],
//   ],
// )

      await conn.execute('UPDATE beds SET status="vacant", customer_id=NULL WHERE id=?', [existing.bed_id])
      await conn.execute('UPDATE beds SET status="occupied", customer_id=? WHERE id=?', [existing.customer_id, newBed.id])

      bedId = newBed.id
      roomNumber = newBed.room_number

      await conn.execute(
        `UPDATE customers SET room_id=?, bed_id=?, room_number=?, bed_number=?, floor_number=? WHERE id=?`,
        [newBed.room_id, newBed.id, newBed.room_number, newBed.bed_number, newBed.floor_number, existing.customer_id],
      )
    }

    if (existing.customer_id) {
      const [custRows] = await conn.execute('SELECT * FROM customers WHERE id = ?', [existing.customer_id])
      const cust = custRows[0] || {}

      await conn.execute(
  `UPDATE customers SET
    name = ?,
    phone = ?,
    address = ?,
    city = ?,
    state = ?,
    aadhaar = ?,
    pan = ?,
    photo_url = ?,
    aadhaar_doc_url = ?,
    aadhaar_front_url = ?,
    aadhaar_back_url = ?,
    pan_doc_url = ?,
    driving_license_url = ?,
    notes = ?,
    monthly_rent = ?,
    due_day = ?,
    security_deposit = ?
   WHERE id = ?`,
  [
    nullish(data.name)
      || nullish(data.customerName)
      || existing.customer_name,

    nullish(data.phone),
    nullish(data.address),
    nullish(data.city),
    nullish(data.state),
    nullish(data.aadhaar),
    nullish(data.pan),

    data.photo !== undefined
      ? data.photo
      : cust.photo_url,

    data.aadhaarDoc !== undefined
      ? data.aadhaarDoc
      : cust.aadhaar_doc_url,

    data.aadhaarFront !== undefined
      ? data.aadhaarFront
      : cust.aadhaar_front_url,

    data.aadhaarBack !== undefined
      ? data.aadhaarBack
      : cust.aadhaar_back_url,

    data.panDoc !== undefined
      ? data.panDoc
      : cust.pan_doc_url,

    data.drivingLicense !== undefined
      ? data.drivingLicense
      : cust.driving_license_url,

    data.notes !== undefined
      ? data.notes
      : cust.notes,

    data.monthlyRent
      ?? existing.monthly_rent,

    data.dueDay
      ?? existing.due_day,

    data.advancePaid != null
      ? Number(data.advancePaid)
      : cust.security_deposit,

    existing.customer_id,
  ],
)
     
    }

    await conn.execute(
      `UPDATE monthly_tenants SET customer_name=?, room_number=?, bed_id=?, monthly_rent=?, due_day=? WHERE id=?`,
      [
        data.customerName || data.name || existing.customer_name,
        roomNumber,
        bedId,
        data.monthlyRent ?? existing.monthly_rent,
        data.dueDay ?? existing.due_day,
        id,
      ],
    )

    
    const checkoutDt =
  data.checkOutDateTime
  && data.checkOutDateTime !== ''
    ? data.checkOutDateTime
    : null

const isTenantCheckout = Boolean(checkoutDt)

if (isTenantCheckout) {
  /*
   * bedId may have changed during a room shift,
   * so use the latest calculated bedId.
   */
  const currentBedId =
    bedId
    || existing.bed_id

  if (currentBedId) {
    await conn.execute(
      `UPDATE beds
       SET
         status = 'vacant',
         customer_id = NULL
       WHERE id = ?`,
      [currentBedId],
    )
  }

  const checkoutDate =
    String(checkoutDt).split(/[T ]/)[0]
    || new Date().toISOString().split('T')[0]

  if (existing.customer_id) {
    await conn.execute(
      `UPDATE customers
       SET
         status = 'checked-out',
         check_out_date = ?,
         check_out_datetime = ?,
         room_id = NULL,
         bed_id = NULL
       WHERE id = ?`,
      [
        checkoutDate,
        checkoutDt,
        existing.customer_id,
      ],
    )
  }

  await conn.execute(
    `UPDATE monthly_tenants
     SET status = 'checked-out'
     WHERE id = ?`,
    [id],
  )

  /*
   * Do not delete monthly tenant,
   * monthly payments, or split payments.
   */

  await conn.commit()

  return {
    id,
    customerId: existing.customer_id,
    status: 'checked-out',
    checkedOut: true,
  }
}

    await conn.commit()
    return getTenant(id)
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

const refreshPendingStatuses = async () => {
  await query(`
    UPDATE monthly_payments
    SET status = CASE
      WHEN amount_paid >= monthly_rent THEN 'paid'
      WHEN amount_paid > 0 THEN 'partial'
      ELSE 'pending'
    END,
    pending_amount = GREATEST(0, monthly_rent - amount_paid)
    WHERE due_date < CURRENT_DATE() AND status != 'paid'
  `)
}

// const sumAdvanceFromSplits = (history, splitsByPayment) => {
//   let total = 0
//   for (const p of history) {
//     for (const s of splitsByPayment[p.id] || []) {
//       const notes = (s.notes || '').toLowerCase()
//       if (notes.includes('advance') || notes.includes('security')) {
//         total += Number(s.amount || 0)
//       }
//     }
//   }
//   return total
// }

const getCustomerMonthlyDetails = async (customerId) => {
  const [customers] = await query(
    'SELECT * FROM customers WHERE id = ?',
    [customerId],
  )

  const customer = customers[0]

  if (!customer) {
    throw Object.assign(
      new Error('Customer not found'),
      { status: 404 },
    )
  }

  const stayType = String(
    customer.stay_type || '',
  ).toLowerCase()

  const [history] = await query(
    `SELECT *
     FROM monthly_payments
     WHERE customer_id = ?
     ORDER BY due_date DESC`,
    [customerId],
  )

  const [tenantRows] = await query(
    `SELECT *
     FROM monthly_tenants
     WHERE customer_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [customerId],
  )

  const tenantRow = tenantRows[0]

  if (
    !tenantRow
    && !history.length
    && !['monthly', 'months'].includes(stayType)
  ) {
    return null
  }

  const splitsByPayment =
    await loadSplitsForPayments(
      history.map((item) => item.id),
    )

  const paymentHistory = history.map(
    (payment) =>
      mapPaymentRecord(
        payment,
        splitsByPayment[payment.id] || [],
      ),
  )

  const advanceFromSplits =
    sumAdvanceFromSplits(
      history,
      splitsByPayment,
    )

  let shifts = []

  if (tenantRow?.id) {
    const [shiftRows] = await query(
      `SELECT *
       FROM monthly_tenant_shifts
       WHERE tenant_id = ?
       ORDER BY shift_date DESC, created_at DESC`,
      [tenantRow.id],
    )

    shifts = shiftRows
  }

  return {
    id: tenantRow?.id || null,
    customerId,
    customerName: customer.name,
    phone: customer.phone || '',

    roomNumber:
      customer.room_number
      || tenantRow?.room_number
      || '',

    monthlyRent: Number(
      tenantRow?.monthly_rent
      ?? customer.monthly_rent
      ?? 0,
    ),

    dueDay:
      tenantRow?.due_day
      ?? customer.due_day
      ?? 1,

    securityDeposit:
      Number(customer.security_deposit ?? 0)
      || advanceFromSplits,

    advancePaid:
      Number(customer.security_deposit ?? 0)
      || advanceFromSplits,

    lastPaidMonth:
      resolveLastPaidRentMonth(
        history,
        splitsByPayment,
      ),

    status: tenantRow?.status || null,
    paymentHistory,

    // Important for customer view after checkout
    shifts,

    checkInDateTime:
      customer.check_in_datetime,

    checkOutDateTime:
      customer.check_out_datetime,

    stayType: 'Monthly',
  }
}


module.exports = {
  mapSplit,
  isAdvanceOnlySplit,
  resolveLastPaidRentMonth,
  loadSplitsForPayments,
  loadTenantHistory,
  syncTenantStatus,
  listTenants,
  getTenant,
  listDues,
  addSplitPayment,
  markTenantPaid,
  getCollectionSummary,
  createTenant,
  deleteTenant,
  listPending,
  listPaid,
  updateTenant,
  refreshPendingStatuses,
  getCustomerMonthlyDetails,
  mapTenant,
  mapPaymentRecord,
}



