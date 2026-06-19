import { Body, Controller, Post, UseGuards } from '@nestjs/common'
import { BearerGuard } from '../../common/guards.js'
import { UserDto } from '../dto/user.dto.js'
import { NewsletterMemberSubscribePayloadDto } from '../dto/newsletter-subscribe.dto.js'

@Controller('users')
export class UsersNewsletterController {
  @Post('/me/newsletters')
  @UseGuards(BearerGuard)
  async subscribeMemberToNewsletter(
    @Body() body: NewsletterMemberSubscribePayloadDto,
  ): Promise<UserDto> {
    return { id: '1', email: 'user@example.com' }
  }
}
