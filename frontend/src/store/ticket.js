//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  defineStore,
  acceptHMRUpdate,
} from 'pinia'
import {
  ref,
  computed,
} from 'vue'

import { useLogger } from '@/composables/useLogger'

import assign from 'lodash/assign'
import findIndex from 'lodash/findIndex'
import get from 'lodash/get'
import set from 'lodash/set'
import head from 'lodash/head'
import matches from 'lodash/matches'
import matchesProperty from 'lodash/matchesProperty'
import groupBy from 'lodash/groupBy'
import orderBy from 'lodash/orderBy'
import uniqBy from 'lodash/uniqBy'
import flatMap from 'lodash/flatMap'
import mapValues from 'lodash/mapValues'

const eqIssue = issue => {
  return matches({ metadata: { number: issue.metadata.number } })
}

const orderByUpdatedAt = items => {
  return orderBy(items, ['metadata.updated_at'], ['desc'])
}

const orderTicketsByUpdatedAt = issueList => {
  issueList.value = orderByUpdatedAt(issueList.value)
}

const deleteItem = (issueList, deletedItem) => {
  const index = findIndex(issueList.value, eqIssue(deletedItem))
  if (index !== -1) {
    issueList.value.splice(index, 1)
  }
}

const putItem = (issueList, newItem) => {
  putToList(issueList.value, newItem, 'metadata.updated_at', eqIssue(newItem))
}

const deleteComment = (issueComments, deletedItem) => {
  const issueNumber = get(deletedItem, ['metadata', 'number'])

  // eslint-disable-next-line
  const index = findIndex(commentForIssue(state, issueNumber), matchesProperty('metadata.id', deletedItem.metadata.id))
  if (index !== -1) {
    get(issueComments.value, [issueNumber]).splice(index, 1)
  }
}

const commentForIssue = (issueComments, issueNumber) => {
  if (!get(issueComments.value, [issueNumber])) {
    set(issueComments.value, [issueNumber], [])
  }
  return get(issueComments.value, [issueNumber])
}

const putComment = (issueComments, newItem) => {
  const issueNumber = get(newItem, ['metadata', 'number'])
  const commentsList = commentForIssue(issueComments, issueNumber)
  const matcher = matchesProperty(['metadata', 'id'], newItem.metadata.id)
  putToList(commentsList, newItem, 'metadata.updated_at', matcher)
}

const putToList = (list, newItem, updatedAtKeyPath, matcher, descending = true) => {
  const index = findIndex(list, matcher)
  if (index !== -1) {
    const item = list[index] // eslint-disable-line security/detect-object-injection
    if (get(item, updatedAtKeyPath) <= get(newItem, updatedAtKeyPath)) {
      list.splice(index, 1, assign({}, item, newItem))
    }
  } else {
    list.push(newItem)
  }
}

function issueKey (projectName, name) {
  return projectName + '/' + name
}

export const useTicketStore = defineStore('ticket', () => {
  const logger = useLogger()

  const issueList = ref([])
  const issueComments = ref({})

  const items = computed(() => {
    return issueList.value
  })

  const issuesMap = computed(() => {
    return groupBy(issueList.value, item => issueKey(item.metadata.projectName, item.metadata.name))
  })

  const labelsMap = computed(() => {
    return mapValues(issuesMap.value, items => uniqBy(flatMap(items, 'data.labels'), 'id'))
  })

  function issues ({ name, projectName }) {
    const key = issueKey(projectName, name)
    return get(issuesMap.value, [key], [])
  }

  function openIssues ({ name, projectName }) {
    return issues({ name, projectName }).filter(issue => issue.metadata.state === 'open')
  }

  function comments ({ issueNumber }) {
    return get(issueComments.value, [issueNumber])
  }

  function latestUpdated ({ name, projectName }) {
    return head(issues({ name, projectName }))
  }

  function latestOpenUpdated ({ name, projectName }) {
    return head(openIssues({ name, projectName }))
  }

  function labels ({ name, projectName }) {
    const key = issueKey(projectName, name)
    return get(labelsMap.value, [key], [])
  }

  function openLabels ({ name, projectName }) {
    return uniqBy(flatMap(openIssues({ name, projectName }), 'data.labels'), 'id')
  }

  function receiveIssues (issues) {
    issueList.value = orderByUpdatedAt(issues)
  }

  function receiveComments (comments) {
    issueComments.value = groupBy(comments, 'metadata.number')
  }

  function handleIssuesEvent ({ type, object }) {
    switch (type) {
      case 'ADDED':
      case 'MODIFIED':
        putItem(issueList, object)
        break
      case 'DELETED':
        deleteItem(issueList, object)
        break
      default:
        logger.error('undhandled event type', type)
    }
    orderTicketsByUpdatedAt(issueList)
  }

  function handleCommentsEvent ({ type, object }) {
    switch (type) {
      case 'ADDED':
      case 'MODIFIED':
        putComment(issueComments, object)
        break
      case 'DELETED':
        deleteComment(issueComments, object)
        break
      default:
        logger.error('undhandled event type', type)
    }
    orderTicketsByUpdatedAt(issueList)
  }

  function clearIssues () {
    issueList.value = []
  }

  function clearComments () {
    issueComments.value = {}
  }

  return {
    items,
    issues,
    openIssues,
    comments,
    latestUpdated,
    latestOpenUpdated,
    labels,
    openLabels,
    receiveIssues,
    receiveComments,
    handleIssuesEvent,
    handleCommentsEvent,
    clearIssues,
    clearComments,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useTicketStore, import.meta.hot))
}
