import type { DatabaseService } from '../../database/database.service';
import { DistrictsService } from './districts.service';

describe('DistrictsService', () => {
  it('blocks approval when the event is not a published church feast', async () => {
    const insert = jest.fn();
    const transaction = {
      update: () => ({
        set: () => ({
          where: () => ({
            returning: async () => [{ id: 1, eventId: 2, districtId: 2 }],
          }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
      insert,
    };
    const databaseService = {
      db: {
        transaction: (run: (tx: typeof transaction) => Promise<unknown>) =>
          run(transaction),
      },
    } as unknown as DatabaseService;

    const service = new DistrictsService(databaseService);

    await expect(
      service.reviewScheduleSubmission(1, 1, { decision: 'approved' }),
    ).rejects.toThrow(
      'Only schedules for published church feasts can be approved.',
    );
    expect(insert).not.toHaveBeenCalled();
  });
});