import { Avatar } from '@mui/material'
import { User, CreditCard, Building2, Clock, CalendarClock, DoorOpen } from 'lucide-react'
import {
  formatCurrency, displayValue, mapStayTypeLabel, getImageSrc,
  formatCheckInDateTime, formatCheckOutDateTime, formatDateTime, formatDate,
} from '../utils/helpers'
import { getDueDateLabel } from '../utils/monthlyPaymentHelpers'
import DocumentSection from './DocumentSection'
import MonthlyPaymentStatusBadge from './monthlyPayments/MonthlyPaymentStatusBadge'

const DetailRow = ({ label, value }) => (
  <div className="flex gap-1.5 py-1 border-b border-slate-100 last:border-0 text-xs">
    <span className="text-slate-500 shrink-0 w-[42%]">{label}</span>
    <span className="font-medium text-slate-900 break-words flex-1">{displayValue(value)}</span>
  </div>
)

const DetailCard = ({ title, icon: Icon, children }) => (
  <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border-b border-slate-100">
      <Icon size={13} className="text-[#0B1F4D] shrink-0" />
      <h3 className="text-xs font-semibold text-[#0B1F4D]">{title}</h3>
    </div>
    <div className="px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-3">{children}</div>
  </div>
)

const hasPaymentData = (record) => {
  const paid = record.totalPaid ?? record.amount ?? 0
  return paid > 0 || (record.payments?.length > 0)
}

const getPaymentTypeLabel = (payment) => {
  if (payment.paymentLabel) return payment.paymentLabel
  const notes = (payment.notes || '').toLowerCase()
  if (notes.includes('advance') || notes.includes('security')) return 'Advance'
  return 'Rent'
}

const CustomerDetailCards = ({ customer, booking, bed, monthlyTenant }) => {
  const stayType = mapStayTypeLabel(customer.stayType || booking?.stayType || monthlyTenant?.stayType)
  const isMonthly = stayType === 'Monthly'
  const monthly = monthlyTenant || null

  const photo = getImageSrc(
    customer.photo ||
    customer.photo_url ||
    booking?.photo ||
    booking?.photo_url,
  )

  const paymentHistory = (monthly?.paymentHistory || []).filter(hasPaymentData)
  const monthlyRent = monthly?.monthlyRent ?? customer.monthlyRent ?? 0
  const securityDeposit = monthly?.securityDeposit ?? monthly?.advancePaid ?? customer.securityDeposit ?? 0

  const checkInCustomer = {
    ...customer,
    checkInDateTime: customer.checkInDateTime || monthly?.checkInDateTime,
    checkInDate: customer.checkInDate,
  }
  const checkOutCustomer = {
    ...customer,
    checkOutDateTime: customer.checkOutDateTime || monthly?.checkOutDateTime,
    checkOutDate: customer.checkOutDate,
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-gradient-to-r from-[#0B1F4D] to-[#1e3a8a] p-2.5 text-white">
        {photo ? (
          <Avatar src={photo} alt={customer.name} sx={{ width: 40, height: 40, border: '2px solid rgba(255,255,255,0.3)' }} />
        ) : (
          <Avatar sx={{ width: 40, height: 40, bgcolor: 'rgba(255,255,255,0.15)', fontSize: 14 }}>{customer.name?.charAt(0) || '?'}</Avatar>
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold truncate">{displayValue(customer.name)}</h2>
          <p className="text-blue-200 text-[10px] capitalize">{displayValue(customer.status, 'Active')} · {stayType}</p>
        </div>
      </div>

      <DetailCard title="Customer Info" icon={User}>
        <DetailRow label="Name" value={customer.name} />
        <DetailRow label="Phone" value={customer.phone} />
        <DetailRow label="Address" value={customer.address} />
        <DetailRow label="City" value={customer.city} />
        <DetailRow label="State" value={customer.state} />
        <DetailRow label="Aadhaar" value={customer.aadhaar} />
      </DetailCard>

      <DetailCard title="Booking Info" icon={Building2}>
        <DetailRow label="Floor" value={booking?.floorNumber ?? bed?.floorNumber ?? customer.floorNumber} />
<DetailRow label="Room" value={booking?.roomNumber ?? customer.roomNumber ?? monthly?.roomNumber} />
<DetailRow label="Bed" value={booking?.bedNumber ?? customer.bedNumber} />
        {/* <DetailRow label="Floor" value={bed?.floorNumber ?? customer.floorNumber} />
        <DetailRow label="Room" value={customer.roomNumber || monthly?.roomNumber} />
        <DetailRow label="Bed" value={customer.bedNumber} /> */}
        <DetailRow label="Stay Type" value={stayType} />
        <DetailRow label="Check-In" value={formatCheckInDateTime(checkInCustomer, booking)} />
        <DetailRow label="Check Out" value={formatCheckOutDateTime(checkOutCustomer, booking)} />
        {isMonthly && (
          <>
            <DetailRow label="Monthly Rent" value={formatCurrency(monthlyRent)} />
            <DetailRow label="Due Day" value={monthly ? getDueDateLabel(monthly.dueDay) : (customer.dueDay ? getDueDateLabel(customer.dueDay) : '—')} />
            {monthly?.lastPaidMonth && <DetailRow label="Last Paid" value={monthly.lastPaidMonth} />}
          </>
        )}
      </DetailCard>

        {booking && !isMonthly && (
  <DetailCard title="Payment Info" icon={CreditCard}>
    <DetailRow label="Total" value={formatCurrency(booking.totalAmount)} />
    <DetailRow label="Advance" value={formatCurrency(booking.advancePaid)} />
    <DetailRow label="Advance Type" value={booking.advancePaymentType || booking.paymentType || '—'} />
    <DetailRow label="Advance Date" value={booking.advancePaymentDate ? formatDate(booking.advancePaymentDate) : '—'} />

    <DetailRow label="Balance" value={formatCurrency(booking.balanceAmount)} />
    <DetailRow label="Balance Type" value={booking.balancePaymentType || '—'} />
    <DetailRow label="Balance Date" value={booking.balancePaymentDate ? formatDate(booking.balancePaymentDate) : '—'} />

    <DetailRow label="Status" value={booking.paymentStatus} />
  </DetailCard>
)}
      {/* {booking && !isMonthly && (
        <DetailCard title="Payment Info" icon={CreditCard}>
          <DetailRow label="Advance" value={formatCurrency(booking.advancePaid)} />
          <DetailRow label="Total" value={formatCurrency(booking.totalAmount)} />
          <DetailRow label="Balance" value={formatCurrency(booking.balanceAmount)} />
          <DetailRow label="Status" value={booking.paymentStatus} />
        </DetailCard>
      )} */}

      {isMonthly && (
        <DetailCard title="Payment Info" icon={CreditCard}>
          <DetailRow label="Security Deposit" value={formatCurrency(securityDeposit)} />
          <DetailRow label="Monthly Rent" value={formatCurrency(monthlyRent)} />
          {monthly?.lastPaidMonth && <DetailRow label="Last Paid Month" value={monthly.lastPaidMonth} />}
          {monthly?.status && <DetailRow label="Rent Status" value={monthly.status} />}
        </DetailCard>
      )}

      {isMonthly && paymentHistory.length > 0 && (
        <DetailCard title="Monthly Payments" icon={Clock}>
          {paymentHistory.map((record) => {
            const advanceTotal = (record.payments || [])
              .filter((p) => getPaymentTypeLabel(p) === 'Advance')
              .reduce((sum, p) => sum + Number(p.amount || 0), 0)

            return (
              <div key={record.id || record.month} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold">{record.month}</span>
                  <MonthlyPaymentStatusBadge status={record.paymentStatus || record.status} />
                </div>
                <DetailRow label="Rent" value={formatCurrency(record.totalRent ?? monthlyRent)} />
                <DetailRow label="Paid" value={formatCurrency(record.totalPaid ?? 0)} />
                {advanceTotal > 0 && <DetailRow label="Advance" value={formatCurrency(advanceTotal)} />}
                {(record.balanceAmount ?? 0) > 0 && <DetailRow label="Balance" value={formatCurrency(record.balanceAmount)} />}
                {record.payments?.map((p) => (
                  <p key={p.id} className="text-[10px] text-slate-600 pl-1">
                    {formatCurrency(p.amount)} · {p.paymentMode} · {getPaymentTypeLabel(p)}
                  </p>
                ))}
              </div>
            )
          })}
        </DetailCard>
      )}

      <DocumentSection customer={{
        ...customer,
        photo:
          customer.photo ||
          customer.photo_url ||
          booking?.photo ||
          booking?.photo_url,
        aadhaarDoc:
          customer.aadhaarDoc ||
          customer.aadhaar_doc_url ||
          booking?.aadhaarDoc ||
          booking?.aadhaar_doc_url,
        aadhaarFront:
          customer.aadhaarFront ||
          customer.aadhaar_front_url ||
          customer.aadhaarDoc ||
          customer.aadhaar_doc_url ||
          booking?.aadhaarFront ||
          booking?.aadhaar_front_url ||
          booking?.aadhaarDoc ||
          booking?.aadhaar_doc_url,
        aadhaarBack:
          customer.aadhaarBack ||
          customer.aadhaar_back_url ||
          booking?.aadhaarBack ||
          booking?.aadhaar_back_url,
      }} />

      {customer.notes && (
        <DetailCard title="Notes" icon={User}>
          <p className="col-span-full text-xs text-slate-700">{customer.notes}</p>
        </DetailCard>
      )}

      {booking?.extendedUpto && (
        <DetailCard title="Extended Stay" icon={CalendarClock}>
          <DetailRow label="Until" value={formatDateTime(booking.extendedUpto)} />
          <DetailRow label="Amount" value={formatCurrency(booking.extendedAmount)} />
          <DetailRow label="Status" value={booking.extendedStatus || '—'} />
          {booking.extendedPaymentType && <DetailRow label="Payment Type" value={booking.extendedPaymentType} />}
        </DetailCard>
      )}

      {/* {booking?.shifts?.length > 0 && (
        <DetailCard title="Room Shift History" icon={DoorOpen}>
          {booking.shifts.map((shift, idx) => (
            <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
              <DetailRow label="From" value={`Floor ${shift.oldFloorNumber ?? '—'} / Room ${shift.oldRoomNumber ?? '—'} / Bed ${shift.oldBedNumber ?? '—'}`} />
              <DetailRow label="To" value={`Floor ${shift.newFloorNumber ?? '—'} / Room ${shift.newRoomNumber ?? '—'} / Bed ${shift.newBedNumber ?? '—'}`} />
              <DetailRow label="Shift Date" value={shift.shiftDate ? formatDate(shift.shiftDate) : '—'} />
            </div>
          ))}

          
        </DetailCard>
      )} */}

{booking?.shifts?.length > 0 && (
  <DetailCard title="Room Shift History" icon={DoorOpen}>
    {booking.shifts.map((shift, idx) => (
      <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
        <DetailRow label="From" value={`Floor ${shift.oldFloorNumber ?? '—'} / Room ${shift.oldRoomNumber ?? '—'} / Bed ${shift.oldBedNumber ?? '—'}`} />
        <DetailRow label="To" value={`Floor ${shift.newFloorNumber ?? '—'} / Room ${shift.newRoomNumber ?? '—'} / Bed ${shift.newBedNumber ?? '—'}`} />
        <DetailRow label="Shift Date" value={shift.shiftDate ? formatDate(shift.shiftDate) : '—'} />
      </div>
    ))}
  </DetailCard>
)}

{monthly?.shifts?.length > 0 && (
  <DetailCard title="Monthly Room Shift History" icon={DoorOpen}>
    {monthly.shifts.map((shift, idx) => (
      <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
        <DetailRow label="From" value={`Floor ${shift.old_floor_number ?? shift.oldFloorNumber ?? '—'} / Room ${shift.old_room_number ?? shift.oldRoomNumber ?? '—'} / Bed ${shift.old_bed_number ?? shift.oldBedNumber ?? '—'}`} />
        <DetailRow label="To" value={`Floor ${shift.new_floor_number ?? shift.newFloorNumber ?? '—'} / Room ${shift.new_room_number ?? shift.newRoomNumber ?? '—'} / Bed ${shift.new_bed_number ?? shift.newBedNumber ?? '—'}`} />
        <DetailRow label="Shift Date" value={shift.shift_date || shift.shiftDate ? formatDate(shift.shift_date || shift.shiftDate) : '—'} />
      </div>
    ))}
  </DetailCard>
)}
    </div>
  )
}

export default CustomerDetailCards


// import { Avatar } from '@mui/material'
// import { User, CreditCard, Building2, Clock, CalendarClock, DoorOpen } from 'lucide-react'
// import {
//   formatCurrency, displayValue, mapStayTypeLabel, getImageSrc,
//   formatCheckInDateTime, formatCheckOutDateTime, formatDateTime, formatDate,
// } from '../utils/helpers'
// import { getDueDateLabel } from '../utils/monthlyPaymentHelpers'
// import DocumentSection from './DocumentSection'
// import MonthlyPaymentStatusBadge from './monthlyPayments/MonthlyPaymentStatusBadge'

// const DetailRow = ({ label, value }) => (
//   <div className="flex gap-1.5 py-1 border-b border-slate-100 last:border-0 text-xs">
//     <span className="text-slate-500 shrink-0 w-[42%]">{label}</span>
//     <span className="font-medium text-slate-900 break-words flex-1">{displayValue(value)}</span>
//   </div>
// )

// const DetailCard = ({ title, icon: Icon, children }) => (
//   <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
//     <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 border-b border-slate-100">
//       <Icon size={13} className="text-[#0B1F4D] shrink-0" />
//       <h3 className="text-xs font-semibold text-[#0B1F4D]">{title}</h3>
//     </div>
//     <div className="px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-3">{children}</div>
//   </div>
// )

// const hasPaymentData = (record) => {
//   const paid = record.totalPaid ?? record.amount ?? 0
//   return paid > 0 || (record.payments?.length > 0)
// }

// const getPaymentTypeLabel = (payment) => {
//   if (payment.paymentLabel) return payment.paymentLabel
//   const notes = (payment.notes || '').toLowerCase()
//   if (notes.includes('advance') || notes.includes('security')) return 'Advance'
//   return 'Rent'
// }

// const CustomerDetailCards = ({ customer, booking, bed, monthlyTenant }) => {
//   const stayType = mapStayTypeLabel(customer.stayType || booking?.stayType || monthlyTenant?.stayType)
//   const isMonthly = stayType === 'Monthly'
//   const monthly = monthlyTenant || null

//   const photo = getImageSrc(
//     customer.photo ||
//     customer.photo_url ||
//     booking?.photo ||
//     booking?.photo_url,
//   )

//   const paymentHistory = (monthly?.paymentHistory || []).filter(hasPaymentData)
//   const monthlyRent = monthly?.monthlyRent ?? customer.monthlyRent ?? 0
//   const securityDeposit = monthly?.securityDeposit ?? monthly?.advancePaid ?? customer.securityDeposit ?? 0

//   const checkInCustomer = {
//     ...customer,
//     checkInDateTime: customer.checkInDateTime || monthly?.checkInDateTime,
//     checkInDate: customer.checkInDate,
//   }
//   const checkOutCustomer = {
//     ...customer,
//     checkOutDateTime: customer.checkOutDateTime || monthly?.checkOutDateTime,
//     checkOutDate: customer.checkOutDate,
//   }

//   return (
//     <div className="space-y-2">
//       <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-gradient-to-r from-[#0B1F4D] to-[#1e3a8a] p-2.5 text-white">
//         {photo ? (
//           <Avatar src={photo} alt={customer.name} sx={{ width: 40, height: 40, border: '2px solid rgba(255,255,255,0.3)' }} />
//         ) : (
//           <Avatar sx={{ width: 40, height: 40, bgcolor: 'rgba(255,255,255,0.15)', fontSize: 14 }}>{customer.name?.charAt(0) || '?'}</Avatar>
//         )}
//         <div className="min-w-0">
//           <h2 className="text-sm font-semibold truncate">{displayValue(customer.name)}</h2>
//           <p className="text-blue-200 text-[10px] capitalize">{displayValue(customer.status, 'Active')} · {stayType}</p>
//         </div>
//       </div>

//       <DetailCard title="Customer Info" icon={User}>
//         <DetailRow label="Name" value={customer.name} />
//         <DetailRow label="Phone" value={customer.phone} />
//         <DetailRow label="Address" value={customer.address} />
//         <DetailRow label="City" value={customer.city} />
//         <DetailRow label="State" value={customer.state} />
//         <DetailRow label="Aadhaar" value={customer.aadhaar} />
//       </DetailCard>

//       <DetailCard title="Booking Info" icon={Building2}>
//         <DetailRow label="Floor" value={booking?.floorNumber ?? bed?.floorNumber ?? customer.floorNumber} />
// <DetailRow label="Room" value={booking?.roomNumber ?? customer.roomNumber ?? monthly?.roomNumber} />
// <DetailRow label="Bed" value={booking?.bedNumber ?? customer.bedNumber} />
//         {/* <DetailRow label="Floor" value={bed?.floorNumber ?? customer.floorNumber} />
//         <DetailRow label="Room" value={customer.roomNumber || monthly?.roomNumber} />
//         <DetailRow label="Bed" value={customer.bedNumber} /> */}
//         <DetailRow label="Stay Type" value={stayType} />
//         <DetailRow label="Check-In" value={formatCheckInDateTime(checkInCustomer, booking)} />
//         <DetailRow label="Check Out" value={formatCheckOutDateTime(checkOutCustomer, booking)} />
//         {isMonthly && (
//           <>
//             <DetailRow label="Monthly Rent" value={formatCurrency(monthlyRent)} />
//             <DetailRow label="Due Day" value={monthly ? getDueDateLabel(monthly.dueDay) : (customer.dueDay ? getDueDateLabel(customer.dueDay) : '—')} />
//             {monthly?.lastPaidMonth && <DetailRow label="Last Paid" value={monthly.lastPaidMonth} />}
//           </>
//         )}
//       </DetailCard>

//         {booking && !isMonthly && (
//   <DetailCard title="Payment Info" icon={CreditCard}>
//     <DetailRow label="Total" value={formatCurrency(booking.totalAmount)} />
//     <DetailRow label="Advance" value={formatCurrency(booking.advancePaid)} />
//     <DetailRow label="Advance Type" value={booking.advancePaymentType || booking.paymentType || '—'} />
//     <DetailRow label="Advance Date" value={booking.advancePaymentDate ? formatDate(booking.advancePaymentDate) : '—'} />

//     <DetailRow label="Balance" value={formatCurrency(booking.balanceAmount)} />
//     <DetailRow label="Balance Type" value={booking.balancePaymentType || '—'} />
//     <DetailRow label="Balance Date" value={booking.balancePaymentDate ? formatDate(booking.balancePaymentDate) : '—'} />

//     <DetailRow label="Status" value={booking.paymentStatus} />
//   </DetailCard>
// )}
//       {/* {booking && !isMonthly && (
//         <DetailCard title="Payment Info" icon={CreditCard}>
//           <DetailRow label="Advance" value={formatCurrency(booking.advancePaid)} />
//           <DetailRow label="Total" value={formatCurrency(booking.totalAmount)} />
//           <DetailRow label="Balance" value={formatCurrency(booking.balanceAmount)} />
//           <DetailRow label="Status" value={booking.paymentStatus} />
//         </DetailCard>
//       )} */}

//       {isMonthly && (
//         <DetailCard title="Payment Info" icon={CreditCard}>
//           <DetailRow label="Security Deposit" value={formatCurrency(securityDeposit)} />
//           <DetailRow label="Monthly Rent" value={formatCurrency(monthlyRent)} />
//           {monthly?.lastPaidMonth && <DetailRow label="Last Paid Month" value={monthly.lastPaidMonth} />}
//           {monthly?.status && <DetailRow label="Rent Status" value={monthly.status} />}
//         </DetailCard>
//       )}

//       {isMonthly && paymentHistory.length > 0 && (
//         <DetailCard title="Monthly Payments" icon={Clock}>
//           {paymentHistory.map((record) => {
//             const advanceTotal = (record.payments || [])
//               .filter((p) => getPaymentTypeLabel(p) === 'Advance')
//               .reduce((sum, p) => sum + Number(p.amount || 0), 0)

//             return (
//               <div key={record.id || record.month} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
//                 <div className="flex items-center justify-between mb-1">
//                   <span className="text-xs font-semibold">{record.month}</span>
//                   <MonthlyPaymentStatusBadge status={record.paymentStatus || record.status} />
//                 </div>
//                 <DetailRow label="Rent" value={formatCurrency(record.totalRent ?? monthlyRent)} />
//                 <DetailRow label="Paid" value={formatCurrency(record.totalPaid ?? 0)} />
//                 {advanceTotal > 0 && <DetailRow label="Advance" value={formatCurrency(advanceTotal)} />}
//                 {(record.balanceAmount ?? 0) > 0 && <DetailRow label="Balance" value={formatCurrency(record.balanceAmount)} />}
//                 {record.payments?.map((p) => (
//                   <p key={p.id} className="text-[10px] text-slate-600 pl-1">
//                     {formatCurrency(p.amount)} · {p.paymentMode} · {getPaymentTypeLabel(p)}
//                   </p>
//                 ))}
//               </div>
//             )
//           })}
//         </DetailCard>
//       )}

//       <DocumentSection customer={{
//         ...customer,
//         photo:
//           customer.photo ||
//           customer.photo_url ||
//           booking?.photo ||
//           booking?.photo_url,
//         aadhaarDoc:
//           customer.aadhaarDoc ||
//           customer.aadhaar_doc_url ||
//           booking?.aadhaarDoc ||
//           booking?.aadhaar_doc_url,
//         aadhaarFront:
//           customer.aadhaarFront ||
//           customer.aadhaar_front_url ||
//           customer.aadhaarDoc ||
//           customer.aadhaar_doc_url ||
//           booking?.aadhaarFront ||
//           booking?.aadhaar_front_url ||
//           booking?.aadhaarDoc ||
//           booking?.aadhaar_doc_url,
//         aadhaarBack:
//           customer.aadhaarBack ||
//           customer.aadhaar_back_url ||
//           booking?.aadhaarBack ||
//           booking?.aadhaar_back_url,
//       }} />

//       {customer.notes && (
//         <DetailCard title="Notes" icon={User}>
//           <p className="col-span-full text-xs text-slate-700">{customer.notes}</p>
//         </DetailCard>
//       )}

//       {booking?.extendedUpto && (
//         <DetailCard title="Extended Stay" icon={CalendarClock}>
//           <DetailRow label="Until" value={formatDateTime(booking.extendedUpto)} />
//           <DetailRow label="Amount" value={formatCurrency(booking.extendedAmount)} />
//           <DetailRow label="Status" value={booking.extendedStatus || '—'} />
//           {booking.extendedPaymentType && <DetailRow label="Payment Type" value={booking.extendedPaymentType} />}
//         </DetailCard>
//       )}

//       {/* {booking?.shifts?.length > 0 && (
//         <DetailCard title="Room Shift History" icon={DoorOpen}>
//           {booking.shifts.map((shift, idx) => (
//             <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
//               <DetailRow label="From" value={`Floor ${shift.oldFloorNumber ?? '—'} / Room ${shift.oldRoomNumber ?? '—'} / Bed ${shift.oldBedNumber ?? '—'}`} />
//               <DetailRow label="To" value={`Floor ${shift.newFloorNumber ?? '—'} / Room ${shift.newRoomNumber ?? '—'} / Bed ${shift.newBedNumber ?? '—'}`} />
//               <DetailRow label="Shift Date" value={shift.shiftDate ? formatDate(shift.shiftDate) : '—'} />
//             </div>
//           ))}

          
//         </DetailCard>
//       )} */}

// {booking?.shifts?.length > 0 && (
//   <DetailCard title="Room Shift History" icon={DoorOpen}>
//     {booking.shifts.map((shift, idx) => (
//       <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
//         <DetailRow label="From" value={`Floor ${shift.oldFloorNumber ?? '—'} / Room ${shift.oldRoomNumber ?? '—'} / Bed ${shift.oldBedNumber ?? '—'}`} />
//         <DetailRow label="To" value={`Floor ${shift.newFloorNumber ?? '—'} / Room ${shift.newRoomNumber ?? '—'} / Bed ${shift.newBedNumber ?? '—'}`} />
//         <DetailRow label="Shift Date" value={shift.shiftDate ? formatDate(shift.shiftDate) : '—'} />
//       </div>
//     ))}
//   </DetailCard>
// )}

// {monthly?.shifts?.length > 0 && (
//   <DetailCard title="Monthly Room Shift History" icon={DoorOpen}>
//     {monthly.shifts.map((shift, idx) => (
//       <div key={shift.id || idx} className="col-span-full mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0 border-slate-100">
//         <DetailRow label="From" value={`Floor ${shift.old_floor_number ?? shift.oldFloorNumber ?? '—'} / Room ${shift.old_room_number ?? shift.oldRoomNumber ?? '—'} / Bed ${shift.old_bed_number ?? shift.oldBedNumber ?? '—'}`} />
//         <DetailRow label="To" value={`Floor ${shift.new_floor_number ?? shift.newFloorNumber ?? '—'} / Room ${shift.new_room_number ?? shift.newRoomNumber ?? '—'} / Bed ${shift.new_bed_number ?? shift.newBedNumber ?? '—'}`} />
//         <DetailRow label="Shift Date" value={shift.shift_date || shift.shiftDate ? formatDate(shift.shift_date || shift.shiftDate) : '—'} />
//       </div>
//     ))}
//   </DetailCard>
// )}
//     </div>
//   )
// }

// export default CustomerDetailCards
