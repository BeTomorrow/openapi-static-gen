import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common'
import { BearerGuard } from '../common/guards.js'
import { AccessTokenClaimsDto } from '../authentication/dto/access-token-claims.dto.js'
import { SuccessResponse } from '../integration/dto/create-member.js'
import { CreateMemberPayloadDto } from './dto/create-member-payload.dto.js'
import { UserDto } from './dto/user.dto.js'

@Controller('users')
export class UsersController {
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async createMember(@Body() body: CreateMemberPayloadDto): Promise<SuccessResponse> {
    return { success: true }
  }

  @Get('/me')
  @UseGuards(BearerGuard)
  async getUser(): Promise<UserDto> {
    return { id: '1', email: 'user@example.com' }
  }

  @Delete('/me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(BearerGuard)
  async deleteUser(): Promise<null> {
    return null
  }
}
