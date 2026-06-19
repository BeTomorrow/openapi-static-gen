import { Body, Controller, Post } from '@nestjs/common'
import { ContactDto } from './dto/contact.dto.js'
import { ContactResponseDto } from './dto/contact-response.dto.js'

@Controller('contact')
export class ContactController {
  @Post()
  async submitContact(@Body() body: ContactDto): Promise<ContactResponseDto> {
    return { ok: true }
  }
}
