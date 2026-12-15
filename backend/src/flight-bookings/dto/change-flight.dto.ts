import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

// FLT-27 (bonus): PATCH /api/flight-bookings/:id/change-flight
export class ChangeFlightDto {
  @ApiProperty({
    example: '6737a1f4c1a2b3c4d5e6f101',
    description:
      'The outbound flight to fly instead (same route); the current one ' +
      'to keep it',
  })
  @IsMongoId({ message: 'outboundFlightId must be a valid id' })
  outboundFlightId: string;

  @ApiPropertyOptional({
    example: '6737a1f4c1a2b3c4d5e6f102',
    description:
      'Round-trip bookings only, required there: the return flight to fly ' +
      'instead; the current one to keep it',
  })
  @IsOptional()
  @IsMongoId({ message: 'returnFlightId must be a valid id' })
  returnFlightId?: string;
}

class ChangeSegmentDto {
  @ApiProperty({ example: '6737a1f4c1a2b3c4d5e6f103' }) flightId: string;
  @ApiProperty({ example: 'MS777' }) flightNumber: string;
  @ApiProperty({ example: 'CAI' }) from: string;
  @ApiProperty({ example: 'LHR' }) to: string;
  @ApiProperty({ example: '2026-12-21T08:00:00.000Z' }) departureAt: string;
  @ApiProperty({ example: '2026-12-21T13:00:00.000Z' }) arrivalAt: string;
  @ApiProperty({ example: 'Economy' }) cabin: string;
  @ApiProperty({ example: 60000, description: 'USD cents' }) subtotal: number;
}

class ChangeRefundDto {
  @ApiProperty({ example: 're_3QabcXYZ' }) refundId: string;
  @ApiProperty({ example: 10000, description: 'USD cents' }) amount: number;
  @ApiProperty({ example: 'USD' }) currency: string;
  @ApiProperty({
    example: 'Pending',
    description: 'Pending, Refunded or Failed',
  })
  status: string;
}

class ChangePayWithBodyDto {
  @ApiProperty({ example: 'flight-change' }) bookingType: string;
  @ApiProperty({ example: '6737c3f4c1a2b3c4d5e6f301' }) bookingId: string;
}

class ChangePayWithDto {
  @ApiProperty({ example: 'POST' }) method: string;
  @ApiProperty({ example: '/api/payments' }) path: string;
  @ApiProperty({ type: ChangePayWithBodyDto }) body: ChangePayWithBodyDto;
}

// FLT-27: what PATCH and GET .../change-flight return for one change.
export class FlightChangeViewDto {
  @ApiProperty({
    example: '6737c3f4c1a2b3c4d5e6f301',
    description: 'Pay with this id as bookingId, bookingType flight-change',
  })
  changeId: string;
  @ApiProperty({ example: '6737b2f4c1a2b3c4d5e6f201' }) bookingId: string;
  @ApiProperty({ example: 'FL-7K2M9Q4X', nullable: true })
  reference: string | null;
  @ApiProperty({
    example: 'PendingPayment',
    description:
      'PendingPayment (a dearer flight, waiting for the difference) or ' +
      'Confirmed (applied)',
  })
  status: string;
  @ApiProperty({
    type: [ChangeSegmentDto],
    description: 'The booking as it is after the change',
  })
  segments: ChangeSegmentDto[];
  @ApiProperty({ example: [0], type: [Number] }) changedSegments: number[];
  @ApiProperty({ example: 50000, description: 'USD cents' }) oldTotal: number;
  @ApiProperty({ example: 60000, description: 'USD cents' }) newTotal: number;
  @ApiProperty({
    example: 10000,
    description: 'USD cents: above 0 to pay, below 0 refunded',
  })
  difference: number;
  @ApiProperty({ example: 'USD' }) currency: string;
  @ApiPropertyOptional({ example: 10000, description: 'PendingPayment only' })
  amountDue?: number;
  @ApiPropertyOptional({
    example: '2026-11-19T12:10:00.000Z',
    description: 'PendingPayment only: end of the 10-minute hold',
  })
  expiresAt?: string;
  @ApiPropertyOptional({ type: ChangePayWithDto })
  payWith?: ChangePayWithDto;
  @ApiPropertyOptional({
    example: '2026-11-19T12:00:00.000Z',
    nullable: true,
    description: 'Confirmed only',
  })
  appliedAt?: string | null;
  @ApiPropertyOptional({
    type: ChangeRefundDto,
    nullable: true,
    description:
      'Confirmed only: the refund of a cheaper fare (null when the fare ' +
      'is the same, or the refund could not start)',
  })
  refund?: ChangeRefundDto | null;
}

// FLT-27: GET /api/flight-bookings/:id/change-flight
export class PendingFlightChangeDto {
  @ApiProperty({
    type: FlightChangeViewDto,
    nullable: true,
    description: 'The change still waiting for its payment, or null',
  })
  pending: FlightChangeViewDto | null;
}
