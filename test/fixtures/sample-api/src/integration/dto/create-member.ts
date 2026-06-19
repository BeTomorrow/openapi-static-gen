export const gender = ['Male', 'Female', 'Unknown', ''] as const
export type Gender = (typeof gender)[number]

export class SuccessResponse {
  success!: boolean
}
