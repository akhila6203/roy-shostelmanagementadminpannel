const { query, getConnection } = require('../config/db')
const { generateId } = require('../utils/helpers')
const { validateCustomerIdentity } = require('../utils/validators')
const mapCustomer = (row) => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  email: row.email,
  address: row.address,
  city: row.city,
  state: row.state,
  aadhaar: row.aadhaar,
  pan: row.pan,
  photo: row.photo_url,
  aadhaarDoc: row.aadhaar_doc_url,
  aadhaarFront: row.aadhaar_front_url || row.aadhaar_doc_url,
  aadhaarBack: row.aadhaar_back_url,
  panDoc: row.pan_doc_url,
  status: row.status,
  roomId: row.room_id,
  bedId: row.bed_id,
  roomNumber: row.room_number,
  bedNumber: row.bed_number,
  floorNumber: row.floor_number,
  checkInDate: row.check_in_date,
  checkInDateTime: row.check_in_datetime,
  checkOutDate: row.check_out_date,
  checkOutDateTime: row.check_out_datetime,
  stayType: row.stay_type,
  securityDeposit: Number(row.security_deposit),
  monthlyRent: Number(row.monthly_rent),
  dueDay: row.due_day,
  joiningDate: row.joining_date,
})

const listCustomers = async ({ status, search, checkInDate, includeDeleted = false } = {}) => {
  let sql = 'SELECT * FROM customers WHERE 1=1'
  const params = []
  if (!includeDeleted && !status) {
    sql += " AND status != 'deleted'"
  }
  if (status) { sql += ' AND status = ?'; params.push(status) }
  if (checkInDate) { sql += ' AND check_in_date = ?'; params.push(checkInDate) }
  if (search) {
    sql += ' AND (name LIKE ? OR phone LIKE ? OR room_number LIKE ?)'
    const q = `%${search}%`
    params.push(q, q, q)
  }
  sql += ' ORDER BY created_at DESC'
  const [rows] = await query(sql, params)
  return rows.map(mapCustomer)
}

const getCustomerById = async (id) => {
  const [rows] = await query('SELECT * FROM customers WHERE id = ?', [id])
  return rows[0] ? mapCustomer(rows[0]) : null
}

const createCustomer = async (data) => {
  validateCustomerIdentity(data, { requireImages: false })

  const id = data.id || generateId('cust')
  await query(
    `INSERT INTO customers (id, name, phone, email, address, city, state, aadhaar, pan,
      photo_url, aadhaar_doc_url, aadhaar_front_url, aadhaar_back_url, pan_doc_url, status, room_id, bed_id, room_number, bed_number,
      floor_number, check_in_date, check_in_datetime, stay_type, security_deposit, monthly_rent, due_day, joining_date)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id, data.name, data.phone, data.email || null, data.address, data.city, data.state,
      data.aadhaar, data.pan, data.photo || null, data.aadhaarDoc || null,
      data.aadhaarFront || data.aadhaarDoc || null, data.aadhaarBack || null, data.panDoc || null,
      data.status || 'checked-in', data.roomId || null, data.bedId || null, data.roomNumber || null,
      data.bedNumber || null, data.floorNumber || null, data.checkInDate || null, data.checkInDateTime || null,
      data.stayType || null, data.securityDeposit || 0, data.monthlyRent || 0, data.dueDay || null,
      data.joiningDate || data.checkInDate || null,
    ],
  )
  return getCustomerById(id)
}

const updateCustomer = async (id, data) => {
  validateCustomerIdentity(data, { requireImages: false })

  await query(
    `UPDATE customers SET name=?, phone=?, email=?, address=?, city=?, state=?, aadhaar=?, pan=?,
      photo_url=?, aadhaar_doc_url=?, aadhaar_front_url=?, aadhaar_back_url=?, pan_doc_url=?,
      room_id=?, bed_id=?, room_number=?, bed_number=?,
      floor_number=?, check_in_date=?, check_in_datetime=?, stay_type=?, security_deposit=?, monthly_rent=?, due_day=?
     WHERE id=?`,
    [
      data.name, data.phone, data.email, data.address, data.city, data.state, data.aadhaar, data.pan,
      data.photo ?? null, data.aadhaarDoc ?? null, data.aadhaarFront ?? null, data.aadhaarBack ?? null,
      data.panDoc ?? null, data.roomId, data.bedId, data.roomNumber, data.bedNumber,
      data.floorNumber, data.checkInDate, data.checkInDateTime, data.stayType, data.securityDeposit || 0,
      data.monthlyRent || 0, data.dueDay, id,
    ],
  )
  return getCustomerById(id)
}

const checkoutCustomer = async (customerId) => {
  const conn = await getConnection()
  try {
    await conn.beginTransaction()
    const [customers] = await conn.execute('SELECT * FROM customers WHERE id = ? FOR UPDATE', [customerId])
    const customer = customers[0]
    if (!customer) throw Object.assign(new Error('Customer not found'), { status: 404 })
    if (customer.status === 'checked-out') {
      throw Object.assign(new Error('Customer is already checked out'), { status: 400 })
    }
    if (customer.status === 'deleted') {
      throw Object.assign(new Error('Customer record has been removed'), { status: 400 })
    }

    // const [bookings] = await conn.execute(
    //   'SELECT * FROM bookings WHERE customer_id = ? AND status IN ("active","booked","reserved") ORDER BY created_at DESC LIMIT 1',
    //   [customerId],
    // )
//     const [tenants] = await conn.execute(
//   'SELECT * FROM monthly_tenants WHERE customer_id = ? LIMIT 1',
//   [customerId],
// )
// const tenant = tenants[0]
const [tenants] = await conn.execute(
  'SELECT * FROM monthly_tenants WHERE customer_id = ? LIMIT 1',
  [customerId],
)
const tenant = tenants[0]

const [bookings] = await conn.execute(
  'SELECT * FROM bookings WHERE customer_id = ? AND status IN ("active","booked","reserved") ORDER BY created_at DESC LIMIT 1',
  [customerId],
)
const booking = bookings[0]
    // const booking = bookings[0]
    // if (booking && Number(booking.balance_amount) > 0) {
    //   throw Object.assign(new Error('Cannot checkout with pending balance'), { status: 400 })
    // }


    // if (booking) {
    if (booking && !tenant) {
  const [payments] = await conn.execute(
    'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM booking_payments WHERE booking_id = ? AND status = "completed"',
    [booking.id],
  )

  let totalPaid = Number(payments[0]?.total_paid || 0)

  // if (
  //   booking.extended_status === 'completed' &&
  //   Number(booking.extended_amount || 0) > 0
  // ) {
  //   totalPaid += Number(booking.extended_amount || 0)
  // }

  const pendingBalance = Math.max(0, Number(booking.total_amount || 0) - totalPaid)

  if (pendingBalance > 0) {
    throw Object.assign(new Error('Cannot checkout with pending balance'), { status: 400 })
  }
}

    const today = new Date().toISOString().split('T')[0]

    await conn.execute(
      'UPDATE customers SET status="checked-out", check_out_date=?, check_out_datetime=NOW() WHERE id=?',
      [today, customerId],
    )

    if (booking) {
      await conn.execute(
        'UPDATE bookings SET status="completed", balance_amount=0, check_out_datetime=COALESCE(check_out_datetime, NOW()) WHERE id=?',
        [booking.id],
      )
    }

    // const [tenants] = await conn.execute(
    //   'SELECT * FROM monthly_tenants WHERE customer_id = ? LIMIT 1',
    //   [customerId],
    // )
    // const tenant = tenants[0]
    if (tenant) {
      await conn.execute(
        'UPDATE customers SET check_out_datetime=COALESCE(check_out_datetime, NOW()) WHERE id=?',
        [customerId],
      )
      

      const [monthlyBalanceRows] = await conn.execute(
  `SELECT COALESCE(SUM(GREATEST(monthly_rent - COALESCE(amount_paid, 0), 0)), 0) AS pending_balance
   FROM monthly_payments
   WHERE tenant_id = ?`,
  [tenant.id],
)

if (Number(monthlyBalanceRows[0]?.pending_balance || 0) > 0) {
  throw Object.assign(new Error('Cannot checkout with pending balance'), { status: 400 })
}
//       const [monthlyBalanceRows] = await conn.execute(
//   `SELECT COALESCE(SUM(GREATEST(monthly_rent - COALESCE(amount_paid, 0), 0)), 0) AS pending_balance
//    FROM monthly_payments
//   //  WHERE tenant_id = ? AND status IN ('pending', 'partial')`,
//   [tenant.id],
// )

// if (Number(monthlyBalanceRows[0]?.pending_balance || 0) > 0) {
//   throw Object.assign(new Error('Cannot checkout with pending balance'), { status: 400 })
// }
      await conn.execute(
  'UPDATE monthly_tenants SET status="checked-out" WHERE id=?',
  [tenant.id],
)
      // await conn.execute('DELETE FROM monthly_tenants WHERE id = ?', [tenant.id])
    }

    if (customer.bed_id) {
      await conn.execute('UPDATE beds SET status="vacant", customer_id=NULL WHERE id=?', [customer.bed_id])
    }

    await conn.commit()
    return getCustomerById(customerId)
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

const deleteCustomer = async (id) => {
  const conn = await getConnection()
  try {
    await conn.beginTransaction()

    const [customers] = await conn.execute('SELECT * FROM customers WHERE id = ? FOR UPDATE', [id])
    const customer = customers[0]
    if (!customer) {
      throw Object.assign(new Error('Customer not found'), { status: 404 })
    }

    if (customer.status === 'deleted') {
      await conn.commit()
      return true
    }

    if (customer.bed_id) {
      await conn.execute('UPDATE beds SET status="vacant", customer_id=NULL WHERE id=?', [customer.bed_id])
    }

    // Soft delete — never DELETE FROM customers (FK CASCADE would remove bookings & payments).
    await conn.execute(
      `UPDATE customers SET
        status='deleted',
        room_id=NULL, bed_id=NULL, room_number=NULL, bed_number=NULL, floor_number=NULL
       WHERE id=?`,
      [id],
    )

    await conn.commit()
    return true
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

module.exports = {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  checkoutCustomer,
  deleteCustomer,
  mapCustomer,
}
