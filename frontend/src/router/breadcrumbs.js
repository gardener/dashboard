//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import get from 'lodash/get'
import pick from 'lodash/pick'

export function projectListBreadcrumbs () {
  return [
    {
      title: 'Projects',
    },
  ]
}

export function newProjectBreadcrumbs () {
  return [
    {
      title: 'Create Project',
    },
  ]
}

export function accountBreadcrumbs () {
  return [
    {
      title: 'Account',
    },
  ]
}

export function settingsBreadcrumbs () {
  return [
    {
      title: 'Settings',
    },
  ]
}

export function announcementBreadcrumbs () {
  return [
    {
      title: 'Dashboard Announcement',
    },
  ]
}

export function membersBreadcrumbs () {
  return [
    {
      title: 'Members',
    },
  ]
}

export function administrationBreadcrumbs () {
  return [
    {
      title: 'Administration',
    },
  ]
}

export function newShootBreadcrumbs () {
  return [
    {
      title: 'Create Cluster',
    },
  ]
}

export function newShootEditorBreadcrumbs () {
  return [
    {
      title: 'Create Cluster Editor',
    },
  ]
}

export function terminalBreadcrumbs () {
  return [
    {
      title: 'Garden Cluster Terminal',
    },
  ]
}

export function shootListBreadcrumbs () {
  return [
    {
      title: 'Project Clusters',
    },
  ]
}

export function seedListBreadcrumbs () {
  return [
    {
      title: 'Seeds',
    },
  ]
}

export function seedItemBreadcrumbs ({ params }) {
  return [
    {
      title: 'Seeds',
      to: {
        name: 'SeedList',
      },
    },
    {
      get title () {
        return get(params, ['name'])
      },
    },
  ]
}

export function credentialsBreadcrumbs () {
  return [
    {
      title: 'Credentials',
    },
  ]
}

export function notFoundBreadcrumbs () {
  return [
    {
      title: 'Oops …',
    },
  ]
}

export function shootItemBreadcrumbs ({ params }) {
  return [
    {
      title: 'Project Clusters',
      get to () {
        return {
          name: 'ShootList',
          params: pick(params, ['namespace']),
        }
      },
    },
    {
      get title () {
        return get(params, ['name'])
      },
    },
  ]
}

export function shootItemTerminalBreadcrumbs ({ params }) {
  return [
    {
      title: 'Project Clusters',
      get to () {
        return {
          name: 'ShootList',
          params: pick(params, ['namespace']),
        }
      },
    },
    {
      get title () {
        return get(params, ['name'])
      },
      get to () {
        return {
          name: 'ShootItem',
          params,
        }
      },
    },
    {
      title: 'Terminal',
    },
  ]
}
