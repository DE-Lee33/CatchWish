import { useState, type FormEvent } from 'react'
import { toApiError } from '../../api/client.ts'
import { updateMyInfo, type MyInfo } from '../../api/members.ts'
import {
  DUPLICATE_EMAIL_ERROR,
  EMAIL_FORMAT_ERROR,
  EMAIL_PATTERN,
  MEMBER_NAME_ERROR,
  PASSWORD_CONFIRM_ERROR,
  PASSWORD_LENGTH_ERROR,
  PASSWORD_MIN_LENGTH,
} from '../auth/memberRules.ts'

type Field = 'memberName' | 'email' | 'currentPassword' | 'newPassword' | 'newPasswordConfirm'
type Values = Record<Field, string>
type FieldErrors = Partial<Record<Field, string>>

type MyInfoFormProps = {
  myInfo: MyInfo
  onSaved: (myInfo: MyInfo) => void
  onCancel: () => void
}

// 칸 5개가 모양이 같아 목록으로 그린다 (SignupForm과 같은 방식)
const FIELDS: { name: Field; label: string; type: string; placeholder: string; autoComplete: string }[] = [
  { name: 'memberName', label: '이름', type: 'text', placeholder: '이름을 입력하세요', autoComplete: 'name' },
  { name: 'email', label: '이메일', type: 'email', placeholder: '알림을 받을 이메일', autoComplete: 'email' },
  { name: 'currentPassword', label: '현재 비밀번호', type: 'password', placeholder: '본인 확인용 (이름·이메일만 바꿔도 필요)', autoComplete: 'current-password' },
  { name: 'newPassword', label: '새 비밀번호', type: 'password', placeholder: '바꿀 때만 입력 (8자 이상)', autoComplete: 'new-password' },
  { name: 'newPasswordConfirm', label: '새 비밀번호 확인', type: 'password', placeholder: '새 비밀번호를 다시 입력하세요', autoComplete: 'new-password' },
]

// 서버 오류 중 어느 칸 문제인지 아는 것은 그 칸 아래에 띄운다
const FIELD_ERRORS: Record<string, [Field, string]> = {
  WRONG_PASSWORD: ['currentPassword', '현재 비밀번호가 올바르지 않습니다.'],
  DUPLICATE_EMAIL: ['email', DUPLICATE_EMAIL_ERROR],
}

// 가입과 같은 규칙으로 미리 알려 준다. 새 비밀번호는 비워 두면 안 바꾸는 것이라 입력했을 때만 검사한다
function validate(values: Values): FieldErrors {
  const errors: FieldErrors = {}
  if (!values.memberName.trim()) errors.memberName = MEMBER_NAME_ERROR
  if (!EMAIL_PATTERN.test(values.email)) errors.email = EMAIL_FORMAT_ERROR
  if (!values.currentPassword) errors.currentPassword = '현재 비밀번호를 입력해주세요.'
  if (values.newPassword && values.newPassword.length < PASSWORD_MIN_LENGTH) errors.newPassword = PASSWORD_LENGTH_ERROR
  if (values.newPassword !== values.newPasswordConfirm) errors.newPasswordConfirm = PASSWORD_CONFIRM_ERROR
  return errors
}

// M3-2 내 정보 수정 폼. 저장에 성공하면 바뀐 정보를 onSaved로 넘겨 MyInfoView가 보기 화면으로 돌아간다
function MyInfoForm({ myInfo, onSaved, onCancel }: MyInfoFormProps) {
  const [values, setValues] = useState<Values>({
    memberName: myInfo.memberName,
    email: myInfo.email,
    currentPassword: '',
    newPassword: '',
    newPasswordConfirm: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validate(values)
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      const saved = await updateMyInfo({
        memberName: values.memberName,
        email: values.email,
        currentPassword: values.currentPassword,
        newPassword: values.newPassword || null,
      })
      onSaved(saved)
    } catch (caught) {
      const { code, message } = toApiError(caught)
      const fieldError = FIELD_ERRORS[code]
      if (fieldError) setErrors({ [fieldError[0]]: fieldError[1] })
      else setFormError(message)
    } finally {
      setSubmitting(false)
    }
  }

  // 브라우저 기본 검사 말풍선 대신 칸 아래 문구로 통일하려고 noValidate
  return (
    <form onSubmit={handleSubmit} noValidate>
      <p>아이디 {myInfo.loginId} (아이디는 바꿀 수 없습니다)</p>
      {FIELDS.map((field) => (
        <div key={field.name}>
          <label>
            {field.label}
            <input
              type={field.type}
              value={values[field.name]}
              onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
              placeholder={field.placeholder}
              autoComplete={field.autoComplete}
              aria-invalid={Boolean(errors[field.name])}
            />
          </label>
          {errors[field.name] && <p role="alert">{errors[field.name]}</p>}
        </div>
      ))}
      {formError && <p role="alert">{formError}</p>}
      <button type="submit" className="button-primary" disabled={submitting}>
        {submitting ? '저장 중...' : '저장'}
      </button>{' '}
      <button type="button" onClick={onCancel} disabled={submitting}>
        취소
      </button>
    </form>
  )
}

export default MyInfoForm
