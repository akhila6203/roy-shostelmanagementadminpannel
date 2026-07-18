
import { createSlice } from '@reduxjs/toolkit'
import { resolveTenantStatus } from '../../utils/monthlyPaymentHelpers'

const syncTenantStatus = (tenant) => {
  const backendStatus = String(tenant?.status || '').toLowerCase()

  // Never overwrite terminal backend statuses
  if (backendStatus === 'checked-out' || backendStatus === 'deleted') {
    return {
      ...tenant,
      status: backendStatus,
    }
  }

  return {
    ...tenant,
    status: resolveTenantStatus(tenant),
  }
}

const isActiveTenant = (tenant) => {
  const status = String(tenant?.status || '').toLowerCase()
  return status !== 'checked-out' && status !== 'deleted'
}

const monthlyPaymentsSlice = createSlice({
  name: 'monthlyPayments',

  initialState: {
    tenants: [],
  },

  reducers: {
    setTenantsList: (state, action) => {
      state.tenants = (action.payload || [])
        .map(syncTenantStatus)
        .filter(isActiveTenant)
    },

    markTenantPaid: (state, action) => {
      const {
        tenantId,
        month,
        amount,
        paymentMode,
        paidDate,
      } = action.payload

      const tenant = state.tenants.find(
        (item) => String(item.id) === String(tenantId),
      )

      if (!tenant) return

      const record = tenant.paymentHistory?.find(
        (payment) => payment.month === month,
      )

      if (record) {
        record.amount = Number(amount)
        record.totalPaid = Number(amount)
        record.paidDate = paidDate
        record.status = 'paid'
        record.paymentStatus = 'paid'
        record.paymentMode = paymentMode
      } else {
        tenant.paymentHistory = tenant.paymentHistory || []

        tenant.paymentHistory.push({
          id: `ph-${tenantId}-${Date.now()}`,
          month,
          amount: Number(amount),
          totalPaid: Number(amount),
          paidDate,
          status: 'paid',
          paymentStatus: 'paid',
          paymentMode,
        })
      }

      tenant.lastPaidMonth = month

      if (
        tenant.status !== 'checked-out'
        && tenant.status !== 'deleted'
      ) {
        tenant.status = resolveTenantStatus(tenant)
      }
    },

    addTenant: (state, action) => {
      const tenant = syncTenantStatus(action.payload)

      if (isActiveTenant(tenant)) {
        state.tenants.unshift(tenant)
      }
    },

    updateTenant: (state, action) => {
      const tenantId =
        action.payload.tenantId
        || action.payload.id

      const updates = action.payload

      const index = state.tenants.findIndex(
        (tenant) => String(tenant.id) === String(tenantId),
      )

      if (index === -1) return

      const updatedTenant = syncTenantStatus({
        ...state.tenants[index],
        ...updates,
        customerName:
          updates.name
          || updates.customerName
          || state.tenants[index].customerName,
      })

      if (!isActiveTenant(updatedTenant)) {
        state.tenants.splice(index, 1)
        return
      }

      state.tenants[index] = updatedTenant
    },

    refreshTenantStatuses: (state) => {
      state.tenants = state.tenants
        .map(syncTenantStatus)
        .filter(isActiveTenant)
    },

    deleteTenant: (state, action) => {
      const tenantId =
        typeof action.payload === 'object'
          ? action.payload.id || action.payload.tenantId
          : action.payload

      state.tenants = state.tenants.filter(
        (tenant) => String(tenant.id) !== String(tenantId),
      )
    },
  },
})

export const {
  setTenantsList,
  markTenantPaid,
  addTenant,
  updateTenant,
  refreshTenantStatuses,
  deleteTenant,
} = monthlyPaymentsSlice.actions

export default monthlyPaymentsSlice.reducer


// import { createSlice } from '@reduxjs/toolkit'
// import { resolveTenantStatus } from '../../utils/monthlyPaymentHelpers'

// const syncTenantStatus = (tenant) => ({
//   ...tenant,
//   status: resolveTenantStatus(tenant),
// })

// const monthlyPaymentsSlice = createSlice({
//   name: 'monthlyPayments',
//   initialState: {
//     tenants: [],
//   },
//   reducers: {
//     setTenantsList: (state, action) => {
//       state.tenants = (action.payload || []).map(syncTenantStatus)
//     },
//     markTenantPaid: (state, action) => {
//       const { tenantId, month, amount, paymentMode, paidDate } = action.payload
//       const tenant = state.tenants.find((t) => t.id === tenantId)
//       if (!tenant) return

//       let record = tenant.paymentHistory?.find((p) => p.month === month)
//       if (record) {
//         record.amount = Number(amount)
//         record.paidDate = paidDate
//         record.status = 'paid'
//         record.paymentMode = paymentMode
//       } else {
//         tenant.paymentHistory = tenant.paymentHistory || []
//         tenant.paymentHistory.push({
//           id: `ph-${tenantId}-${Date.now()}`,
//           month,
//           amount: Number(amount),
//           paidDate,
//           status: 'paid',
//           paymentMode,
//         })
//       }

//       tenant.lastPaidMonth = month
//       tenant.status = resolveTenantStatus(tenant)
//     },
//     addTenant: (state, action) => {
//       state.tenants.unshift(syncTenantStatus(action.payload))
//     },
//     updateTenant: (state, action) => {
//       const { tenantId, ...updates } = action.payload
//       const index = state.tenants.findIndex((t) => t.id === tenantId)
//       if (index === -1) return
//       state.tenants[index] = syncTenantStatus({
//         ...state.tenants[index],
//         ...updates,
//         customerName: updates.name || updates.customerName || state.tenants[index].customerName,
//       })
//     },
//     refreshTenantStatuses: (state) => {
//       state.tenants = state.tenants.map(syncTenantStatus)
//     },
//     deleteTenant: (state, action) => {
//       state.tenants = state.tenants.filter((t) => t.id !== action.payload)
//     },
//   },
// })

// export const {
//   setTenantsList, markTenantPaid, addTenant, updateTenant, refreshTenantStatuses, deleteTenant,
// } = monthlyPaymentsSlice.actions
// export default monthlyPaymentsSlice.reducer
