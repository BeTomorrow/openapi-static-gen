import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { EmailAuthenticationRequestDto } from './dto/email-authentication-request.dto.js'
import { ExternalIssuerAuthenticationRequestDto } from './dto/external-issuer-authentication-request.dto.js'
import { TokensRefreshBodyDto } from './dto/tokens-refresh-body.dto.js'
import { UserTokensDto } from './dto/external-issuer-authentication-request.dto.js'

function getOrUnauthorized<T>(value: T): T {
  return value
}

@Controller('auth')
export class AuthenticationController {
  @Post('/email')
  @HttpCode(HttpStatus.OK)
  async authWithEmail(@Body() authRequest: EmailAuthenticationRequestDto): Promise<UserTokensDto> {
    return getOrUnauthorized({ accessToken: 'a', refreshToken: 'b' })
  }

  /**
   * Authenticate a user using an external OAuth provider.
   * If there is no matching account, create one.
   */
  @Post('/facebook')
  @HttpCode(HttpStatus.OK)
  async authWithFacebook(
    @Body() authRequest: ExternalIssuerAuthenticationRequestDto,
  ): Promise<UserTokensDto> {
    return { accessToken: 'a', refreshToken: 'b' }
  }

  /**
   * @param refreshRequest Refresh token payload
   * @returns New access and refresh tokens
   */
  @Post('/refresh')
  @HttpCode(HttpStatus.OK)
  async refreshTokens(@Body() refreshRequest: TokensRefreshBodyDto): Promise<UserTokensDto> {
    return getOrUnauthorized({ accessToken: 'a', refreshToken: 'b' })
  }
}
