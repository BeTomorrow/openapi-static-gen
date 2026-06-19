export const gender = ['F', 'M', 'O', ''] as const
export type Gender = (typeof gender)[number]

export class SetCustomerDetailsRequest {
  gender?: Gender
}
