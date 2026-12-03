import { classCatalog } from '../../src/features/class-picker/classData.ts'
import { GAME_CLASSES } from './data/classes.generated.ts'

export * from '../../src/features/class-picker/classData.ts'
export const CLASS_DATA = classCatalog(GAME_CLASSES)
