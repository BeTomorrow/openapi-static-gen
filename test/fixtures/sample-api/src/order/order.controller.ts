import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common'
import { AnonymousOrBearerGuard, BearerGuard, RateLimitGuard } from '../common/guards.js'
import { AccessTokenClaimsDto } from '../authentication/dto/access-token-claims.dto.js'
import { BookingDto, MobileAdditionalTicketDto } from './dto/booking.dto.js'
import { NewCinemaOrderDto } from './dto/new-order.dto.js'
import { OrderDto } from './dto/order.dto.js'

@Controller('order')
export class OrderController {
  @Post('cinema-sessions')
  @UseGuards(RateLimitGuard)
  @UseGuards(AnonymousOrBearerGuard)
  @HttpCode(HttpStatus.CREATED)
  async createCinemaOrder(@Body() body: NewCinemaOrderDto): Promise<OrderDto> {
    return { id: '1', type: body.cinemaId as never, currencyCode: 'EUR' as never }
  }
}

@Controller('bookings')
export class OrderBookingController {
  @Get('/me/upcoming')
  @UseGuards(BearerGuard)
  async getUpcomingBookings(): Promise<BookingDto[]> {
    return []
  }

  @Get('/me/past')
  @UseGuards(BearerGuard)
  async getPastBookings(): Promise<BookingDto[]> {
    return []
  }

  @Delete('/me/:bookingId/cancel')
  @UseGuards(BearerGuard)
  async cancelUpcomingBooking(@Param('bookingId') bookingId: string): Promise<BookingDto> {
    return { id: bookingId }
  }

  @Get('/me/additional-tickets')
  @UseGuards(BearerGuard)
  async getMobileAdditionalTickets(): Promise<MobileAdditionalTicketDto[]> {
    return []
  }
}
