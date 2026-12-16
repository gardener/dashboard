//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from 'vitest'
import { strict as assert } from 'assert'
import { chain } from 'lodash-es'
import createTicketCache from '../lib/cache/tickets.js'

function timestamp (secondsFromNow = 0) {
  return new Date(Date.now() + secondsFromNow * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
}

function createIssue ({ number, name = 'foo', projectName = 'test', state = 'open', updatedAt }) {
  updatedAt = updatedAt || timestamp()
  return {
    number,
    updated_at: updatedAt,
    metadata: {
      number,
      updated_at: updatedAt,
      name,
      projectName,
      state,
    },
  }
}

function createComment ({ number, id, updatedAt }) {
  updatedAt = updatedAt || new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  return {
    metadata: {
      number,
      id,
      updated_at: updatedAt,
    },
  }
}

describe('cache', function () {
  describe('tickets', function () {
    const firstIssue = createIssue({ number: 1 })
    const secondIssue = createIssue({ number: 2 })
    const thirdIssue = createIssue({ number: 3, name: 'bar' })
    const firstComment = createComment({ id: 42, number: 1 })
    const allIssues = [firstIssue, secondIssue, thirdIssue]
    let cache
    let emitter
    let emitSpy

    beforeEach(async function () {
      cache = createTicketCache()
      emitter = cache.emitter
      emitSpy = vi.spyOn(emitter, 'emit')
      for (const issue of allIssues) {
        await cache.addOrUpdateIssue({ issue })
      }

      await cache.addOrUpdateComment({ issueNumber: firstComment.metadata.number, comment: firstComment })
      assert.strictEqual(emitSpy.mock.calls.length, 4)
      emitSpy.mockClear()
    })

    describe('#onIssue', function () {
      it('should register an EventListener for "issue"', function () {
        const fn = () => {}
        const onSpy = vi.spyOn(emitter, 'on')
        cache.on('issue', fn)
        expect(onSpy).toHaveBeenCalledTimes(1)
        expect(onSpy.mock.calls[0]).toEqual(['issue', fn])
      })
    })

    describe('#onComment', function () {
      it('should register an EventListener for "comment"', function () {
        const fn = () => {}
        const onSpy = vi.spyOn(emitter, 'on')
        cache.on('comment', fn)
        expect(onSpy).toHaveBeenCalledTimes(1)
        expect(onSpy.mock.calls[0]).toEqual(['comment', fn])
      })
    })

    describe('#getIssues', function () {
      it('should return all issues', function () {
        expect(cache.getIssues()).toEqual(allIssues)
        expect(emitSpy).not.toHaveBeenCalled()
      })
    })

    describe('#getIssueCount', function () {
      it('should return the number of cached issues', function () {
        expect(cache.getIssueCount()).toBe(3)
      })
    })

    describe('#getCommentCount', function () {
      it('should return the number of cached comments', function () {
        expect(cache.getCommentCount()).toBe(1)
      })
    })

    describe('#getIssue', function () {
      it('should return the first issue', function () {
        expect(cache.getIssue(1)).toBe(firstIssue)
        expect(emitSpy).not.toHaveBeenCalled()
      })
    })

    describe('#addOrUpdateIssue', function () {
      it('should update the first issue', async function () {
        const newTimestamp = timestamp(+60)
        const issue = chain(firstIssue)
          .cloneDeep()
          .set(['metadata', 'updated_at'], newTimestamp)
          .set(['updated_at'], newTimestamp)
          .value()
        await cache.addOrUpdateIssue({ issue })
        expect(emitSpy).toHaveBeenCalledTimes(1)
        expect(emitSpy.mock.calls[0]).toEqual(['issue', {
          kind: 'issue',
          type: 'MODIFIED',
          object: issue,
        }])
      })

      it('should not update the first issue', async function () {
        const oldTimestamp = timestamp(-60)
        const issue = chain(firstIssue)
          .cloneDeep()
          .set(['metadata', 'updated_at'], oldTimestamp)
          .set(['updated_at'], oldTimestamp)
          .value()
        await cache.addOrUpdateIssue({ issue })
        expect(emitSpy).not.toHaveBeenCalled()
      })

      it('should update and index an issue without metadata.updated_at', async function () {
        const newTimestamp = timestamp(+120)
        const issue = {
          number: 1,
          updated_at: newTimestamp,
          metadata: {
            number: 1,
            name: 'foo',
            projectName: 'test',
          },
        }
        const mapFn = async (item) => ({
          ...item,
          metadata: {
            ...item.metadata,
            updated_at: item.updated_at,
          },
        })
        await cache.addOrUpdateIssue({ issue, mapFn })
        expect(emitSpy).toHaveBeenCalledTimes(1)
        const mappedIssue = emitSpy.mock.calls[0][1].object
        expect(emitSpy.mock.calls[0]).toEqual(['issue', {
          kind: 'issue',
          type: 'MODIFIED',
          object: mappedIssue,
        }])
        expect(mappedIssue.metadata.updated_at).toBe(newTimestamp)
        expect(cache.getIssue(1)).toBe(mappedIssue)
        expect(cache.getIssuesForShoot({ projectName: 'test', name: 'foo' })).toContain(mappedIssue)

        // A subsequent newer update must still succeed
        emitSpy.mockClear()
        const newerTimestamp = timestamp(+180)
        const newerIssue = createIssue({ number: 1, updatedAt: newerTimestamp })
        await cache.addOrUpdateIssue({ issue: newerIssue })
        expect(emitSpy).toHaveBeenCalledTimes(1)
        expect(emitSpy.mock.calls[0]).toEqual(['issue', {
          kind: 'issue',
          type: 'MODIFIED',
          object: newerIssue,
        }])
        expect(cache.getIssue(1)).toBe(newerIssue)
      })

      it('should not restore an issue removed while mapping an update', async function () {
        const issue = createIssue({ number: 1, updatedAt: timestamp(+60) })
        let resolveMapping
        const mapFn = () => new Promise(resolve => {
          resolveMapping = resolve
        })

        const update = cache.addOrUpdateIssue({ issue, mapFn })
        cache.removeIssue({ issue: firstIssue })
        resolveMapping(issue)

        await expect(update).resolves.toBe(false)
        expect(cache.getIssue(1)).toBeUndefined()
        expect(cache.getIssuesForShoot({ projectName: 'test', name: 'foo' })).toEqual([secondIssue])
        expect(emitSpy).toHaveBeenCalledTimes(2)
        expect(emitSpy.mock.calls).not.toContainEqual(['issue', expect.objectContaining({ type: 'MODIFIED' })])
      })
    })

    describe('#removeIssue', function () {
      it('should remove the first issue', function () {
        cache.removeIssue({ issue: firstIssue })
        expect(emitSpy).toHaveBeenCalledTimes(2)
        expect(emitSpy.mock.calls[0]).toEqual(['issue', {
          kind: 'issue',
          type: 'DELETED',
          object: firstIssue,
        }])
        expect(emitSpy.mock.calls[1]).toEqual(['comment', {
          kind: 'comment',
          type: 'DELETED',
          object: firstComment,
        }])
      })
    })

    describe('#addOrUpdateComment', function () {
      it('should update the first comment', async function () {
        const comment = chain(firstComment)
          .cloneDeep()
          .set(['metadata', 'updated_at'], timestamp(+60))
          .value()
        const issueNumber = comment.metadata.number
        await cache.addOrUpdateComment({ issueNumber, comment })
        expect(emitSpy).toHaveBeenCalledTimes(1)
        expect(emitSpy.mock.calls[0]).toEqual(['comment', {
          kind: 'comment',
          type: 'MODIFIED',
          object: comment,
        }])
      })

      it('should not update the first comment', async function () {
        const comment = chain(firstComment)
          .cloneDeep()
          .set(['metadata', 'updated_at'], timestamp(-60))
          .value()
        const issueNumber = comment.metadata.number
        await cache.addOrUpdateComment({ issueNumber, comment })
        expect(emitSpy).not.toHaveBeenCalled()
      })
    })

    describe('#removeComment', function () {
      it('should remove the first comment', function () {
        cache.removeComment({ issueNumber: firstComment.metadata.number, comment: firstComment })
        expect(emitSpy).toHaveBeenCalledTimes(1)
        expect(emitSpy.mock.calls[0]).toEqual(['comment', {
          kind: 'comment',
          type: 'DELETED',
          object: firstComment,
        }])
      })
    })

    describe('#getIssueNumbersForNameAndProjectName', function () {
      it('should return the issueNumbers for name "foo" and project "test"', function () {
        const numbers = cache.getIssueNumbersForNameAndProjectName({ projectName: 'test', name: 'foo' })
        expect(numbers).toEqual([1, 2])
        expect(emitSpy).not.toHaveBeenCalled()
      })
    })

    describe('#getIssuesForShoot', function () {
      it('should return issues matching projectName and name', function () {
        const result = cache.getIssuesForShoot({ projectName: 'test', name: 'foo' })
        expect(result).toEqual([firstIssue, secondIssue])
        expect(emitSpy).not.toHaveBeenCalled()
      })

      it('should return empty array for unknown shoot', function () {
        const result = cache.getIssuesForShoot({ projectName: 'test', name: 'unknown' })
        expect(result).toEqual([])
      })

      it('should update index when issue is removed', function () {
        cache.removeIssue({ issue: firstIssue })
        const result = cache.getIssuesForShoot({ projectName: 'test', name: 'foo' })
        expect(result).toEqual([secondIssue])
      })

      it('should update index when issue is updated with new shoot', async function () {
        const newTimestamp = new Date(Date.now() + 60000).toISOString()
        const updatedIssue = {
          number: 1,
          updated_at: newTimestamp,
          metadata: {
            number: 1,
            updated_at: newTimestamp,
            name: 'bar',
            projectName: 'test',
          },
        }
        await cache.addOrUpdateIssue({ issue: updatedIssue })
        expect(cache.getIssuesForShoot({ projectName: 'test', name: 'foo' })).toEqual([secondIssue])
        expect(cache.getIssuesForShoot({ projectName: 'test', name: 'bar' })).toEqual([thirdIssue, updatedIssue])
      })
    })

    describe('#getOpenIssuesForShoot', function () {
      it('should return only open issues matching projectName and name', async function () {
        const closedIssue = createIssue({ number: 4, state: 'closed' })
        await cache.addOrUpdateIssue({ issue: closedIssue })

        const result = cache.getOpenIssuesForShoot({ projectName: 'test', name: 'foo' })
        expect(result).toEqual([firstIssue, secondIssue])
        expect(emitSpy).toHaveBeenCalledTimes(1)
      })
    })

    describe('#getCommentsForIssue', function () {
      it('should return the all comments for the first issue', function () {
        const comments = cache.getCommentsForIssue({ issueNumber: 1 })
        expect(comments).toHaveLength(1)
        expect(comments[0]).toEqual(firstComment)
        expect(emitSpy).not.toHaveBeenCalled()
      })
    })
  })
})
