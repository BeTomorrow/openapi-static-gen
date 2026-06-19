import { Controller, Get } from '@nestjs/common'
import { SessionDto } from '../sessions/dto/session.dto.js'

@Controller('sessions')
export class SessionsController {
  @Get('/:id')
  async getSession(): Promise<SessionDto> {
    return {
      id: '1',
      cinemaId: 'c1',
      isSoldOut: false,
      sessionId: 's1',
      filmId: 'f1',
      scheduledFilmId: 'sf1',
      globalEventId: null,
      attributes: [],
    }
  }
}
