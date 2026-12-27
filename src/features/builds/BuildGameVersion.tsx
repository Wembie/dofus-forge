import { useTranslation } from 'react-i18next'
import type { BuildGameVersions } from './publicBuilds.ts'
import './buildGameVersion.css'

export function BuildGameVersion({ build, compact = false }: { build: BuildGameVersions; compact?: boolean }) {
  const { t } = useTranslation()
  const origin = build.created_game_version?.trim()
  const saved = build.game_version?.trim()
  return (
    <span className="build-game-version">
      {(!compact || origin || !saved) && (
        <span>{origin ? t('build_game_created', { version: origin }) : t('build_game_unknown')}</span>
      )}
      {saved && (!origin || (!compact && saved !== origin)) && (
        <span>{t('build_game_saved', { version: saved })}</span>
      )}
    </span>
  )
}
