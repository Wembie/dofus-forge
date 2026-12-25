import { AccountAvatar } from '@/features/builds/FollowListModal.tsx'
import { StreakFrame } from '@/features/profile/StreakFrame.tsx'
import { streakFrameTier } from '@/features/profile/milestones.ts'
import { effectiveAvatarUrl } from '@/features/profile/exclusiveAppearance.ts'
import type { CommunityMember } from './api.ts'

/** A player's avatar with the frame they show on their profile. */
export function MemberAvatar({ member }: { member: CommunityMember }) {
  return (
    <StreakFrame tier={streakFrameTier(member.bestStreak)} frameMode={member.frameMode} frameCosmeticId={member.frameCosmeticId}>
      <AccountAvatar username={member.username} url={effectiveAvatarUrl(member.avatarUrl, member.exclusiveAvatarSlug)} />
    </StreakFrame>
  )
}
