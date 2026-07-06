import { TextField, Box } from '@mui/material'
import DatePickerField from './DatePickerField'
import { fieldSx } from '../utils/layout'
import { currentTimeHHMM } from '../utils/helpers'

const timeFieldSx = {
  ...fieldSx,
  width: '100%',
}

/** Stacked date picker + time field — works in narrow drawers */
const DateTimeSplitField = ({
  dateLabel,
  timeLabel,
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  required,
}) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%', gridColumn: '1 / -1' }}>
    <DatePickerField
      label={dateLabel}
      value={dateValue}
      onChange={onDateChange}
    />
    <TextField
      type="time"
      label={timeLabel}
      value={timeValue || ''}
      required={required}
      onChange={(e) => onTimeChange(e.target.value)}
      InputLabelProps={{ shrink: true }}
      sx={timeFieldSx}
      size="small"
      fullWidth
    />
  </Box>
)

/** Store local wall-clock time as MySQL datetime string (no UTC shift). */
export const combineDateAndTime = (date, time) => {
  if (!date) return ''
  const t = time || currentTimeHHMM()
  const [h, m] = String(t).split(':')
  const hh = String(h).padStart(2, '0')
  const mm = String(m ?? '0').padStart(2, '0')
  return `${date} ${hh}:${mm}:00`
}

export const splitDateTime = (value) => {
  if (!value) return { date: '', time: '' }
  const s = String(value).trim()

  const mysqlMatch = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
  if (mysqlMatch) {
    return { date: mysqlMatch[1], time: mysqlMatch[2] }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { date: s, time: currentTimeHHMM() }
  }

  const d = new Date(s.includes('T') || s.endsWith('Z') ? s : s.replace(' ', 'T'))
  if (!Number.isNaN(d.getTime())) {
    const pad = (n) => String(n).padStart(2, '0')
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    }
  }

  const [datePart] = s.split(/[T ]/)
  return { date: datePart || '', time: currentTimeHHMM() }
}

export default DateTimeSplitField
