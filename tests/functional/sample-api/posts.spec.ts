/**
 * Scope: Sample functional API tests for a public placeholder REST API.
 *
 * These tests demonstrate the framework's preferred shape: typed responses,
 * shared fixtures, direct Playwright assertions, and stable sample data.
 */

import { expect, test } from '../../../src/core/fixtures';

interface Post {
  userId: number;
  id: number;
  title: string;
  body: string;
}

test.describe('Sample posts API', () => {
  test('TC-SAMPLE-001: list posts returns records @functional @smoke', async ({ api }) => {
    const posts = await api.get<Post[]>('/posts');

    expect(Array.isArray(posts)).toBe(true);
    expect(posts.length).toBeGreaterThan(0);
    expect(posts[0]).toEqual(expect.objectContaining({
      userId: expect.any(Number),
      id: expect.any(Number),
      title: expect.any(String),
      body: expect.any(String),
    }));
  });

  test('TC-SAMPLE-002: get post by id returns expected record @functional', async ({ api }) => {
    const post = await api.get<Post>('/posts/1');

    expect(post.id).toBe(1);
    expect(post.userId).toBeGreaterThan(0);
    expect(post.title.length).toBeGreaterThan(0);
  });

  test('TC-SAMPLE-003: create post accepts a JSON body @functional', async ({ api }) => {
    const created = await api.post<Post>('/posts', {
      data: {
        userId: 1,
        title: 'sample api automation post',
        body: 'created by a generic Playwright API test',
      },
    });

    expect(created).toEqual(expect.objectContaining({
      userId: 1,
      title: 'sample api automation post',
      body: 'created by a generic Playwright API test',
    }));
    expect(created.id).toBeGreaterThan(0);
  });
});
