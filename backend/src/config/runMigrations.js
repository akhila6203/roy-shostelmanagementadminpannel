const fs = require('fs')
const path = require('path')
const MIGRATIONS_DIR = path.join(__dirname, '../../database/migrations')

const CUSTOMER_COLUMNS = [
  ['aadhaar_front_url', 'TEXT NULL'],
  ['aadhaar_back_url', 'TEXT NULL'],
  ['driving_license_url', 'TEXT NULL'],
  ['notes', 'TEXT NULL'],
]

const columnExists = async (conn, dbName, table, column) => {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
    [dbName, table, column],
  )
  return Number(rows[0].count) > 0
}

const tableExists = async (conn, dbName, table) => {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.tables
     WHERE table_schema = ? AND table_name = ?`,
    [dbName, table],
  )
  return Number(rows[0].count) > 0
}

const EXPENSE_COLUMNS = [
  ['receipt_url', 'TEXT NULL'],
]

const ensureCustomerSoftDeleteStatus = async (conn, dbName, logger) => {
  const [rows] = await conn.query(
    `SELECT COLUMN_TYPE AS col FROM information_schema.columns
     WHERE table_schema = ? AND table_name = 'customers' AND column_name = 'status'`,
    [dbName],
  )
  const colType = rows[0]?.col || ''
  if (!colType.includes("'deleted'")) {
    logger.info?.('Adding deleted value to customers.status enum')
    await conn.query(
      `ALTER TABLE customers MODIFY COLUMN status ENUM('checked-in', 'checked-out', 'deleted') DEFAULT 'checked-in'`,
    )
  }
}

const runMigrations = async (conn, dbName, logger = console) => {
  for (const [column, definition] of CUSTOMER_COLUMNS) {
    const exists = await columnExists(conn, dbName, 'customers', column)
    if (!exists) {
      logger.info?.(`Adding column customers.${column}`)
      await conn.query(`ALTER TABLE customers ADD COLUMN ${column} ${definition}`)
    }
  }

  const splitsExists = await tableExists(conn, dbName, 'monthly_payment_splits')
  if (!splitsExists && fs.existsSync(MIGRATIONS_DIR)) {
    const migrationFile = path.join(MIGRATIONS_DIR, '001_split_payments.sql')
    if (fs.existsSync(migrationFile)) {
      logger.info?.('Running migration: 001_split_payments.sql')
      const sql = fs.readFileSync(migrationFile, 'utf8')
      await conn.query(sql)
    }
  }

  for (const [column, definition] of EXPENSE_COLUMNS) {
    const exists = await columnExists(conn, dbName, 'expenses', column)
    if (!exists) {
      logger.info?.(`Adding column expenses.${column}`)
      await conn.query(`ALTER TABLE expenses ADD COLUMN ${column} ${definition}`)
    }
  }

  await ensureCustomerSoftDeleteStatus(conn, dbName, logger)

  await ensureBedDeleteFk(conn, dbName, logger)
  await ensureRoomDeleteFk(conn, dbName, logger)
}

const fkExists = async (conn, dbName, table, constraintName) => {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.table_constraints
     WHERE table_schema = ? AND table_name = ? AND constraint_name = ?`,
    [dbName, table, constraintName],
  )
  return Number(rows[0].count) > 0
}

const ensureBedDeleteFk = async (conn, dbName, logger) => {
  const bedCol = await columnExists(conn, dbName, 'bookings', 'bed_id')
  if (!bedCol) return

  const hasNewFk = await fkExists(conn, dbName, 'bookings', 'bookings_bed_id_fk')
  if (hasNewFk) return

  logger.info?.('Updating bookings.bed_id FK for safe bed deletion')
  const [fks] = await conn.query(
    `SELECT constraint_name FROM information_schema.key_column_usage
     WHERE table_schema = ? AND table_name = 'bookings' AND column_name = 'bed_id'
       AND referenced_table_name = 'beds'`,
    [dbName],
  )
  for (const row of fks) {
    if (row.constraint_name && row.constraint_name !== 'bookings_bed_id_fk') {
      await conn.query(`ALTER TABLE bookings DROP FOREIGN KEY \`${row.constraint_name}\``)
    }
  }
  await conn.query('ALTER TABLE bookings MODIFY bed_id VARCHAR(36) NULL')
  if (!(await fkExists(conn, dbName, 'bookings', 'bookings_bed_id_fk'))) {
    await conn.query(
      'ALTER TABLE bookings ADD CONSTRAINT bookings_bed_id_fk FOREIGN KEY (bed_id) REFERENCES beds(id) ON DELETE SET NULL',
    )
  }
}

const ensureRoomDeleteFk = async (conn, dbName, logger) => {
  const roomCol = await columnExists(conn, dbName, 'bookings', 'room_id')
  if (!roomCol) return

  const hasNewFk = await fkExists(conn, dbName, 'bookings', 'bookings_room_id_fk')
  if (hasNewFk) return

  logger.info?.('Updating bookings.room_id FK for safe room deletion')
  const [fks] = await conn.query(
    `SELECT constraint_name FROM information_schema.key_column_usage
     WHERE table_schema = ? AND table_name = 'bookings' AND column_name = 'room_id'
       AND referenced_table_name = 'rooms'`,
    [dbName],
  )
  for (const row of fks) {
    if (row.constraint_name && row.constraint_name !== 'bookings_room_id_fk') {
      await conn.query(`ALTER TABLE bookings DROP FOREIGN KEY \`${row.constraint_name}\``)
    }
  }
  await conn.query('ALTER TABLE bookings MODIFY room_id VARCHAR(36) NULL')
  if (!(await fkExists(conn, dbName, 'bookings', 'bookings_room_id_fk'))) {
    await conn.query(
      'ALTER TABLE bookings ADD CONSTRAINT bookings_room_id_fk FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL',
    )
  }
}

module.exports = {
  fs,
  path,
  MIGRATIONS_DIR,
  CUSTOMER_COLUMNS,
  columnExists,
  tableExists,
  EXPENSE_COLUMNS,
  ensureCustomerSoftDeleteStatus,
  runMigrations,
}
