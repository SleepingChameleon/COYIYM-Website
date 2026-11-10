import type { DatabaseService } from '../../database/database.service';
import { PostsService } from './posts.service';

describe('PostsService', () => {
  it('skips review history when another request already reviewed the post', async () => {
    const insert = jest.fn();
    const transaction = {
      update: () => ({
        set: () => ({
          where: () => ({
            returning: async () => [],
          }),
        }),
      }),
      insert,
    };

    const database = {
      db: {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: 1, status: 'pending' }],
            }),
          }),
        }),
        transaction: (run: (tx: typeof transaction) => Promise<unknown>) =>
          run(transaction),
      },
    } as unknown as DatabaseService;

    const service = new PostsService(database);

    await expect(
      service.review(1, 1, { decision: 'approved' }),
    ).rejects.toThrow('Only pending posts can be reviewed.');

    expect(insert).not.toHaveBeenCalled();
  });
  it('rejects publication when another request already published the post', async () => {
    const database = {
      db: {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: 1, status: 'approved' }],
            }),
          }),
        }),
        update: () => ({
          set: () => ({
            where: () => ({
              returning: async () => [],
            }),
          }),
        }),
      },
    } as unknown as DatabaseService;

    const service = new PostsService(database);

    await expect(service.publish(1)).rejects.toThrow(
      'Only approved posts can be published.',
    );
  });
});
