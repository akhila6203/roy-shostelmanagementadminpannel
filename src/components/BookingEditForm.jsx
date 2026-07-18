import { useMemo, useState, useEffect } from 'react'
import { TextField, MenuItem, Typography, Box } from '@mui/material'
import DatePickerField from './DatePickerField'
import DateTimeSplitField, { splitDateTime } from './DateTimeSplitField'
import PaymentStatusSelect from './PaymentStatusSelect'
import FileUpload from './FileUpload'
import { getVacantFloors, getVacantRooms, getVacantBedsForRoom, filterVacantBeds } from '../utils/vacancyHelpers'
import { formatCurrency } from '../utils/helpers'
import { fileStateFromUrl } from '../utils/fileHelpers'
import { sanitizeDigits, sanitizePan } from '../utils/validators'
import { fieldSx, drawerFormStackSx, amountFieldSx, drawerSectionSx, drawerSelectMenuProps } from '../utils/layout'

const paymentTypes = ['Cash', 'UPI', 'Card', 'Bank Transfer']
const selectMenuProps = drawerSelectMenuProps

const Section = ({ title, children }) => (
  <Box sx={{ ...drawerSectionSx }}>
    <Typography variant="subtitle2" sx={{ fontFamily: 'Poppins', fontWeight: 600, mb: 1, color: '#0f172a', fontSize: '0.8125rem' }}>{title}</Typography>
    <Box sx={drawerFormStackSx}>{children}</Box>
  </Box>
)

const ValidatedField = ({
  label,
  value,
  onChange,
  error,
  required = false,
  inputType = 'text',
  onBlur,
  ...rest
}) => {
  const handleChange = (event) => {
    const raw = event.target.value
    if (inputType === 'mobile' || inputType === 'aadhaar') {
      onChange(sanitizeDigits(raw, inputType === 'mobile' ? 10 : 12))
      return
    }
    if (inputType === 'pan') {
      onChange(sanitizePan(raw))
      return
    }
    onChange(raw)
  }

  const inputProps = {}
  if (inputType === 'mobile' || inputType === 'aadhaar') {
    inputProps.inputMode = 'numeric'
    inputProps.maxLength = inputType === 'mobile' ? 10 : 12
  }
  if (inputType === 'pan') {
    inputProps.maxLength = 10
    inputProps.style = { textTransform: 'uppercase' }
  }

  return (
    <TextField
      fullWidth
      label={label}
      value={value ?? ''}
      onChange={handleChange}
      onBlur={onBlur}
      required={required}
      error={!!error}
      helperText={error}
      sx={fieldSx}
      size="small"
      inputProps={inputProps}
      {...rest}
    />
  )
}

const BookingEditForm = ({
  booking,
  customer,
  floors,
  rooms,
  beds,
  form,
  onChange,
  errors = {},
  onBlurField,
  onPhotoDataChange,
}) => {
  const [photoFile, setPhotoFile] = useState(null)
  const [aadhaarFile, setAadhaarFile] = useState(null)
  const [aadhaarBackFile, setAadhaarBackFile] = useState(null)


  
  useEffect(() => {
  const imageSource = customer || booking
  if (!imageSource) return

  setPhotoFile(fileStateFromUrl(imageSource.photo, 'photo.jpg'))
  setAadhaarFile(fileStateFromUrl(imageSource.aadhaarFront || imageSource.aadhaarDoc, 'aadhaar-front.jpg'))
  setAadhaarBackFile(fileStateFromUrl(imageSource.aadhaarBack, 'aadhaar-back.jpg'))
}, [booking?.id, customer?.id])
  // const imageSource = customer || booking

  // useEffect(() => {
  //   if (!imageSource) return
  //   setPhotoFile(fileStateFromUrl(imageSource.photo, 'photo.jpg'))
  //   setAadhaarFile(fileStateFromUrl(imageSource.aadhaarFront || imageSource.aadhaarDoc, 'aadhaar-front.jpg'))
  //   setAadhaarBackFile(fileStateFromUrl(imageSource.aadhaarBack, 'aadhaar-back.jpg'))
  // }, [booking?.id, customer?.id, imageSource])

  useEffect(() => {
    onPhotoDataChange?.({
      photoFile,
      aadhaarFile,
      aadhaarBackFile,
      customer,
    })
  }, [photoFile, aadhaarFile, aadhaarBackFile, customer, onPhotoDataChange])

  const vacantBedsList = useMemo(() => filterVacantBeds(beds), [beds])

  const vacantFloors = useMemo(
    () => getVacantFloors(floors, vacantBedsList, rooms),
    [floors, vacantBedsList, rooms],
  )

  const shiftRooms = useMemo(
    () => getVacantRooms(rooms, vacantBedsList, floors, form.newFloorId),
    [rooms, vacantBedsList, floors, form.newFloorId],
  )

  const shiftBeds = useMemo(
    () => getVacantBedsForRoom(vacantBedsList, form.newRoomId, rooms),
    [vacantBedsList, form.newRoomId, rooms],
  )

  const checkIn = splitDateTime(booking.checkInDateTime || booking.checkInDate || '')
  const extended = splitDateTime(booking.extendedUpto || '')
  const balanceAmount = Math.max(0, (Number(form.totalAmount) || 0) - (Number(form.advancePaid) || 0))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Section title="Customer Information">
        <ValidatedField label="Full Name" value={form.name} onChange={(v) => onChange({ name: v })} error={errors.name} required onBlur={() => onBlurField?.('name')} />
        <ValidatedField label="Mobile Number" value={form.phone} onChange={(v) => onChange({ phone: v })} error={errors.phone} required inputType="mobile" onBlur={() => onBlurField?.('phone')} />
        <ValidatedField label="Address" value={form.address} onChange={(v) => onChange({ address: v })} error={errors.address} required onBlur={() => onBlurField?.('address')} />
        <ValidatedField label="City" value={form.city} onChange={(v) => onChange({ city: v })} error={errors.city} required onBlur={() => onBlurField?.('city')} />
        <ValidatedField label="State" value={form.state} onChange={(v) => onChange({ state: v })} error={errors.state} required onBlur={() => onBlurField?.('state')} />
      </Section>

      <Section title="Identity Information">
        <ValidatedField label="Aadhaar Number" value={form.aadhaar} onChange={(v) => onChange({ aadhaar: v })} error={errors.aadhaar} required inputType="aadhaar" onBlur={() => onBlurField?.('aadhaar')} />
        <ValidatedField label="PAN Number" value={form.pan} onChange={(v) => onChange({ pan: v })} error={errors.pan} required inputType="pan" onBlur={() => onBlurField?.('pan')} />
        <Box sx={{ gridColumn: '1 / -1' }}>
          <FileUpload label="Photo" value={photoFile} onChange={setPhotoFile} accept="image/*" captureMode="user" />
        </Box>
        <Box sx={{ gridColumn: '1 / -1' }}>
          <FileUpload label="Aadhaar Front" value={aadhaarFile} onChange={setAadhaarFile} accept="image/*" />
        </Box>
        <Box sx={{ gridColumn: '1 / -1' }}>
          <FileUpload label="Aadhaar Back" value={aadhaarBackFile} onChange={setAadhaarBackFile} accept="image/*" />
        </Box>
      </Section>

      <Section title="Booking Information">
        <TextField label="Floor" value={booking.floorNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Room" value={booking.roomNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Bed" value={booking.bedNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Duration" value={booking.duration ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Stay Type" value={booking.stayType ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Check-In Date" value={checkIn.date || '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <TextField label="Check-In Time" value={checkIn.time || '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" fullWidth />
        <DateTimeSplitField
          dateLabel="Check-Out Date"
          timeLabel="Check-Out Time"
          dateValue={form.checkOutDate}
          timeValue={form.checkOutTime}
          onDateChange={(v) => onChange({ checkOutDate: v })}
          onTimeChange={(v) => onChange({ checkOutTime: v })}
        />
      </Section>

      <Section title="Payment Information">
        <TextField
          fullWidth
          type="number"
          label="Total Amount"
          value={form.totalAmount}
          onChange={(e) => onChange({ totalAmount: e.target.value })}
          sx={amountFieldSx}
          size="small"
        />
        <TextField
          fullWidth
          type="number"
          label="Advance"
          value={form.advancePaid}
          onChange={(e) => onChange({ advancePaid: e.target.value })}
          sx={amountFieldSx}
          size="small"
        />
        <TextField select fullWidth label="Advance Payment Type" value={form.advancePaymentType} onChange={(e) => onChange({ advancePaymentType: e.target.value })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
          {paymentTypes.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
        </TextField>
        <DatePickerField
          label="Advance Payment Date"
          value={form.advancePaymentDate}
          onChange={(v) => onChange({ advancePaymentDate: v })}
        />
        <PaymentStatusSelect
          label="Advance Payment Status"
          value={form.advancePaymentStatus || form.paymentStatus || 'pending'}
          onChange={(e) => onChange({ advancePaymentStatus: e.target.value, paymentStatus: e.target.value })}
        />

        <TextField
          fullWidth
          label="Balance"
          value={formatCurrency(balanceAmount)}
          InputProps={{ readOnly: true }}
          sx={{ ...fieldSx, '& input': { fontWeight: 600, color: balanceAmount > 0 ? '#ea580c' : '#15803d' } }}
          size="small"
        />
        {balanceAmount > 0 && (
          <>
            <TextField select fullWidth label="Balance Payment Type" value={form.balancePaymentType} onChange={(e) => onChange({ balancePaymentType: e.target.value })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
              {paymentTypes.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
            </TextField>
            <DatePickerField label="Balance Payment Date" value={form.balancePaymentDate} onChange={(v) => onChange({ balancePaymentDate: v })} />
            <PaymentStatusSelect
              label="Balance Payment Status"
              value={form.balancePaymentStatus || (form.balancePaymentDate ? 'completed' : 'pending')}
              onChange={(e) => onChange({
                balancePaymentStatus: e.target.value,
                paymentStatus: e.target.value === 'completed' ? 'completed' : form.paymentStatus,
              })}
            />
          </>
        )}
      </Section>

      <Section title="Extend Stay">
        <DateTimeSplitField
          dateLabel="Extended Upto Date"
          timeLabel="Extended Upto Time"
          dateValue={form.extendedDate || extended.date}
          timeValue={
            (form.extendedDate || extended.date)
              ? (form.extendedTime || extended.time || '')
              : ''
          }
          onDateChange={(v) => onChange({ extendedDate: v })}
          onTimeChange={(v) => onChange({ extendedTime: v })}
        />
        <TextField fullWidth type="number" label="Extension Amount" value={form.extendedAmount} onChange={(e) => onChange({ extendedAmount: e.target.value })} sx={amountFieldSx} size="small" />
        <TextField select fullWidth label="Extension Payment Type" value={form.extendedPaymentType} onChange={(e) => onChange({ extendedPaymentType: e.target.value })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
          {paymentTypes.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
        </TextField>
        <PaymentStatusSelect
          label="Extension Payment Status"
          value={form.extendedStatus === 'completed' ? 'completed' : 'pending'}
          onChange={(e) => onChange({ extendedStatus: e.target.value })}
        />
        <DatePickerField
          label="Extension Paid Date"
          value={form.extendedPaymentDate}
          onChange={(v) => onChange({ extendedPaymentDate: v })}
        />
      </Section>

      <Section title="Room Shift">
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', gridColumn: '1 / -1' }}>Current Location</Typography>
        <TextField fullWidth label="Old Floor" value={booking.floorNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" />
        <TextField fullWidth label="Old Room" value={booking.roomNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" />
        <TextField fullWidth label="Old Bed" value={booking.bedNumber ?? '—'} InputProps={{ readOnly: true }} sx={fieldSx} size="small" />
        <DatePickerField label="Shift Date" value={form.shiftDate} onChange={(v) => onChange({ shiftDate: v })} />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', gridColumn: '1 / -1', mt: 0.5 }}>New Location</Typography>
        <TextField select fullWidth label="New Floor" value={form.newFloorId} onChange={(e) => onChange({ newFloorId: e.target.value, newRoomId: '', newBedId: '' })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
          <MenuItem value="">Select floor</MenuItem>
          {vacantFloors.length === 0
            ? <MenuItem value="" disabled>No vacant floors available</MenuItem>
            : vacantFloors.map((f) => <MenuItem key={f.id} value={f.id}>{f.name}</MenuItem>)}
        </TextField>
        <TextField select fullWidth label="New Room" value={form.newRoomId} disabled={!form.newFloorId} onChange={(e) => onChange({ newRoomId: e.target.value, newBedId: '' })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
          <MenuItem value="">Select room</MenuItem>
          {shiftRooms.length === 0
            ? <MenuItem value="" disabled>No vacant rooms available</MenuItem>
            : shiftRooms.map((r) => <MenuItem key={r.id} value={r.id}>Room {r.roomNumber}</MenuItem>)}
        </TextField>
        <TextField select fullWidth label="New Bed" value={form.newBedId} disabled={!form.newRoomId} onChange={(e) => onChange({ newBedId: e.target.value })} sx={fieldSx} size="small" SelectProps={{ MenuProps: selectMenuProps }}>
          <MenuItem value="">Select bed</MenuItem>
          {shiftBeds.length === 0
            ? <MenuItem value="" disabled>No vacant beds available</MenuItem>
            : shiftBeds.map((b) => <MenuItem key={b.id} value={b.id}>Bed {b.bedNumber}</MenuItem>)}
        </TextField>
      </Section>
    </Box>
  )
}

export default BookingEditForm
