import { useTranslation } from 'react-i18next'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'

function ClassOptions() {
  return CLASS_DATA.map(c => <ClassOption key={c.id} id={c.id} />)
}
function ClassOption({ id }: { id: string }) {
  return <option value={id}>{useClassName(id)}</option>
}

/** Explore's class select: in the toolbar on wide screens and in the filters dialog. */
export function ClassChoice({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="explore-select">
      <label htmlFor={id}>{t('class')}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{t('explore_all_classes')}</option>
        <ClassOptions />
      </select>
    </div>
  )
}
