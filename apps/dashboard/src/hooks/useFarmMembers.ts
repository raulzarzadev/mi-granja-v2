'use client'

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { RootState } from '@/features/store'
import { trackInvitationSent } from '@/lib/analytics/track'
import { toDate } from '@/lib/dates'
import { auth, db } from '@/lib/firebase'
import { DEFAULT_PERMISSIONS, FarmCollaborator } from '@/types/collaborators'
import { FarmInvitation, FarmPermission } from '@/types/farm'

/**
 * Hook unificado: miembros de la granja basados exclusivamente en farmInvitations
 * "Colaboradores" = invitaciones aceptadas (status === 'accepted')
 */
export const useFarmMembers = (farmId?: string) => {
  const [invitations, setInvitations] = useState<FarmInvitation[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { user } = useSelector((s: RootState) => s.auth)
  const { currentFarm } = useSelector((s: RootState) => s.farm)

  const load = useCallback(async () => {
    // Mantener función manual de refresco usando getDocs (opcional)
    if (!farmId) {
      setInvitations([])
      return
    }
    try {
      const qInv = query(collection(db, 'farmInvitations'), where('farmId', '==', farmId))
      const snap = await getDocs(qInv)
      const data = snap.docs.map((d) => {
        const v = d.data() as any
        return {
          id: d.id,
          ...v,
          expiresAt: toDate(v.expiresAt),
          createdAt: toDate(v.createdAt),
          updatedAt: toDate(v.updatedAt),
          acceptedAt: v.acceptedAt ? toDate(v.acceptedAt) : undefined,
        } as FarmInvitation
      })
      setInvitations(data)
    } catch (e) {
      console.error('Error load() farm members', e)
    }
  }, [farmId])

  // Suscripción en tiempo real
  useEffect(() => {
    if (!farmId) {
      setInvitations([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    const qInv = query(collection(db, 'farmInvitations'), where('farmId', '==', farmId))
    const unsub = onSnapshot(
      qInv,
      (snap) => {
        const data = snap.docs.map((d) => {
          const v = d.data() as any
          return {
            id: d.id,
            ...v,
            expiresAt: toDate(v.expiresAt),
            createdAt: toDate(v.createdAt),
            updatedAt: toDate(v.updatedAt),
            acceptedAt: v.acceptedAt ? toDate(v.acceptedAt) : undefined,
          } as FarmInvitation
        })
        setInvitations(data)
        setIsLoading(false)
      },
      (err) => {
        console.error('Error realtime farm members', err)
        setError('Error en tiempo real')
        setIsLoading(false)
      },
    )
    return () => unsub()
  }, [farmId])

  // Colaboradores activos = accepted
  const collaborators: FarmCollaborator[] = useMemo(() => {
    return invitations.map((i) => {
      // Si la invitación está aceptada y el email coincide con el usuario autenticado
      // pero aún no tiene userId persistido, usamos el user.id actual para que
      // los permisos funcionen correctamente.
      const resolvedUserId =
        (i as any).userId ||
        (i.status === 'accepted' && user?.email && user.email === i.email ? user.id : i.email)

      return {
        id: i.id,
        farmId: i.farmId,
        userId: resolvedUserId,
        email: i.email,
        role: i.role,
        permissions: i.permissions ?? (DEFAULT_PERMISSIONS[i.role] as FarmPermission[]),
        isActive: i.status === 'accepted',
        invitedBy: i.invitedBy,
        invitedAt: i.createdAt,
        acceptedAt: (i as any).acceptedAt || i.updatedAt,
        createdAt: i.createdAt,
        updatedAt: i.updatedAt,
        notes: (i as any).notes,
        invitationMeta: {
          invitationId: (i as any).invitationId || i.id,
          status: i.status,
          role: i.role,
          invitedBy: i.invitedBy,
          invitedByEmail: (i as any).invitedByEmail,
          invitedAt: i.createdAt,
          acceptedAt: (i as any).acceptedAt,
        },
      }
    })
  }, [invitations, user])

  // Permisos efectivos del usuario actual (owner = todos)
  const myEffectivePermissions = useMemo(() => {
    if (!currentFarm || !user) return [] as FarmPermission[]
    if (currentFarm.ownerId === user.id) {
      return [
        { module: 'animals', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'breeding', actions: ['create', 'read', 'update', 'delete'] },
        {
          module: 'reminders',
          actions: ['create', 'read', 'update', 'delete'],
        },
        { module: 'areas', actions: ['create', 'read', 'update', 'delete'] },
        {
          module: 'collaborators',
          actions: ['create', 'read', 'update', 'delete'],
        },
        { module: 'reports', actions: ['create', 'read', 'update', 'delete'] },
      ] as FarmPermission[]
    }
    const me = collaborators.find((c) => c.userId === user.id && c.isActive)
    return me?.permissions || []
  }, [currentFarm, user, collaborators])

  // hasPermissions: verifica si el usuario actual tiene TODAS las acciones solicitadas en un módulo
  const hasPermissions = useCallback(
    (
      module: FarmPermission['module'],
      required: FarmPermission['actions'][number] | FarmPermission['actions'][number][],
    ) => {
      // Owner siempre true
      if (currentFarm && user && currentFarm.ownerId === user.id) return true

      // Gerentes y administradores conservan la gestión del equipo
      const me = collaborators.find((c) => c.userId === user?.id && c.isActive)
      if (module === 'collaborators' && (me?.role === 'admin' || me?.role === 'manager'))
        return true

      const requiredArr = Array.isArray(required) ? required : [required]
      return requiredArr.every((act) =>
        myEffectivePermissions.some((p) => p.module === module && p.actions.includes(act)),
      )
    },
    [currentFarm, user, collaborators, myEffectivePermissions],
  )

  const pendingInvitations = invitations.filter((i) => i.status === 'pending')
  //const activeCollaborators = collaborators.filter((i) => i.isActive)

  // Invitación nueva
  const inviteCollaborator = async (
    email: string,
    role: FarmCollaborator['role'],
    invitedBy: string,
  ) => {
    if (!farmId) throw new Error('ID de granja requerido')

    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 7)

    const docData = {
      farmId,
      email: email.toLowerCase().trim(),
      role,
      permissions: DEFAULT_PERMISSIONS[role],
      invitedBy,
      status: 'pending',
      token: `${farmId}_${globalThis.crypto.randomUUID()}`,
      expiresAt: Timestamp.fromDate(expiresAt),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }
    const ref = await addDoc(collection(db, 'farmInvitations'), docData)
    const created = {
      id: ref.id,
      ...docData,
      expiresAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any
    setInvitations((prev) => [...prev, created])
    await sendInvitationEmail(ref.id).catch(() => {
      setError(
        'La invitación se guardó, pero no se pudo enviar el correo. Puedes reenviarlo desde Invitaciones.',
      )
    })
    trackInvitationSent()
    return created
  }

  // Aceptar invitación (interno / administrador)
  const acceptInvitation = async (invitationId: string, userId: string) => {
    const ref = doc(db, 'farmInvitations', invitationId)
    const now = Timestamp.now()
    await updateDoc(ref, {
      status: 'accepted',
      userId,
      acceptedAt: now,
      updatedAt: now,
    })
    // Añadir a arrays de la granja para validación por reglas
    try {
      const inv = invitations.find((i) => i.id === invitationId)
      if (inv?.farmId) {
        const farmRef = doc(db, 'farms', inv.farmId)
        await updateDoc(farmRef, {
          collaboratorsIds: arrayUnion(userId),
          ...(inv.email ? { collaboratorsEmails: arrayUnion(inv.email.toLowerCase()) } : {}),
        })
      }
    } catch (e) {
      console.warn('No se pudo actualizar arrays de colaboradores en farm:', e)
    }
    setInvitations((prev) =>
      prev.map((i) =>
        i.id === invitationId
          ? {
              ...i,
              status: 'accepted',
              userId,
              acceptedAt: new Date(),
              updatedAt: new Date(),
            }
          : i,
      ),
    )
  }

  // Cancelar (marcar rechazada) si pending
  const cancelInvitation = async (invitationId: string) => {
    const ref = doc(db, 'farmInvitations', invitationId)
    await updateDoc(ref, { status: 'rejected', updatedAt: Timestamp.now() })
    setInvitations((prev) =>
      prev.map((i) =>
        i.id === invitationId ? { ...i, status: 'rejected', updatedAt: new Date() } : i,
      ),
    )
  }

  // Revocar (accepted -> revoked)
  const revokeInvitation = async (invitationId: string) => {
    // Lógica: revocar (temporal) requiere permiso update sobre colaboradores
    if (!hasPermissions('collaborators', 'update')) {
      throw new Error('No autorizado para revocar invitaciones')
    }
    const inv = invitations.find((i) => i.id === invitationId && i.farmId === farmId)
    if (!inv) throw new Error('Invitación no encontrada')
    const batch = writeBatch(db)
    batch.update(doc(db, 'farmInvitations', invitationId), {
      status: 'revoked',
      updatedAt: Timestamp.now(),
    })
    batch.update(doc(db, 'farms', inv.farmId), {
      ...((inv as any).userId ? { collaboratorsIds: arrayRemove((inv as any).userId) } : {}),
      collaboratorsEmails: arrayRemove(inv.email.toLowerCase()),
    })
    await batch.commit()
    setInvitations((prev) =>
      prev.map((i) =>
        i.id === invitationId ? { ...i, status: 'revoked', updatedAt: new Date() } : i,
      ),
    )
  }

  // Eliminar definitiva
  const deleteInvitation = async (invitationId: string) => {
    // Eliminar definitiva: requiere permiso delete sobre colaboradores
    if (!hasPermissions('collaborators', 'delete')) {
      throw new Error('No autorizado para eliminar invitaciones')
    }
    const inv = invitations.find((i) => i.id === invitationId && i.farmId === farmId)
    if (!inv) throw new Error('Invitación no encontrada')
    const batch = writeBatch(db)
    batch.update(doc(db, 'farms', inv.farmId), {
      ...((inv as any).userId ? { collaboratorsIds: arrayRemove((inv as any).userId) } : {}),
      collaboratorsEmails: arrayRemove(inv.email.toLowerCase()),
    })
    batch.delete(doc(db, 'farmInvitations', invitationId))
    await batch.commit()
    setInvitations((prev) => prev.filter((i) => i.id !== invitationId))
  }

  // Update role / notes / reactivar
  const updateCollaborator = async (
    invitationId: string,
    updates: Partial<{
      role: FarmCollaborator['role']
      isActive: boolean
      notes: string | null
      permissions: FarmPermission[]
    }>,
  ) => {
    if (!hasPermissions('collaborators', 'update')) {
      throw new Error('No autorizado para editar colaboradores')
    }
    const inv = invitations.find((i) => i.id === invitationId)
    if (!inv || inv.farmId !== farmId) throw new Error('Invitación no encontrada')

    const updateData: any = { updatedAt: Timestamp.now() }
    if (updates.role) {
      updateData.role = updates.role
      updateData.permissions = updates.permissions ?? DEFAULT_PERMISSIONS[updates.role]
    }
    if (updates.permissions) updateData.permissions = updates.permissions
    if ('notes' in updates) updateData.notes = updates.notes

    if (typeof updates.isActive === 'boolean') {
      updateData.status = updates.isActive ? 'accepted' : 'revoked'
    }

    const batch = writeBatch(db)
    batch.update(doc(db, 'farmInvitations', invitationId), updateData)
    if (typeof updates.isActive === 'boolean') {
      const membership = updates.isActive ? arrayUnion : arrayRemove
      batch.update(doc(db, 'farms', inv.farmId), {
        ...((inv as any).userId ? { collaboratorsIds: membership((inv as any).userId) } : {}),
        collaboratorsEmails: membership(inv.email.toLowerCase()),
      })
    }
    await batch.commit()

    setInvitations((prev) =>
      prev.map((i) => (i.id === invitationId ? { ...i, ...updateData, updatedAt: new Date() } : i)),
    )
  }

  const resendInvitation = async ({ invitationId }: { invitationId: string }) => {
    const inv = invitations.find((i) => i.id === invitationId)
    if (!inv) throw new Error('Invitación no encontrada')
    if (inv.status !== 'pending') {
      throw new Error('Sólo se pueden reenviar invitaciones pendientes')
    }
    await sendInvitationEmail(invitationId)
  }

  const getCollaboratorStats = () => {
    const active = collaborators
    const pending = pendingInvitations
    const byRole = active.reduce(
      (acc, c) => {
        acc[c.role] = (acc[c.role] || 0) + 1
        return acc
      },
      {} as Record<string, number>,
    )

    return {
      total: active.length,
      pending: pending.length,
      byRole,
    }
  }

  const sendInvitationEmail = async (invitationId: string) => {
    try {
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Usuario no autenticado')
      const response = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ purpose: 'invitation', invitationId }),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'No se pudo enviar la invitación')
      }
    } catch (error) {
      console.warn('Fallo al enviar email de invitación:', error)
      throw error
    }
  }

  return {
    // Estado
    collaborators,
    invitations: pendingInvitations,
    isLoading,
    error,

    // Acciones
    inviteCollaborator,
    acceptInvitation,
    cancelInvitation,
    revokeInvitation,
    deleteInvitation,
    updateCollaborator,
    resendInvitation,
    hasPermissions,

    // Utilidades
    getCollaboratorStats,
    refresh: load,
  }
}
