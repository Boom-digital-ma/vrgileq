'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

export async function updateProfile(formData: FormData) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: 'Unauthorized' }

    const data: Record<string, string> = {
      full_name: formData.get('fullName') as string,
      phone: formData.get('phone') as string,
      address_line: formData.get('address') as string,
      city: formData.get('city') as string,
      state: formData.get('state') as string,
      zip_code: formData.get('zip') as string,
      updated_at: new Date().toISOString()
    }

    const country = formData.get('country') as string | null
    if (country) data.country = country

    const { error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        ...data
      }, { onConflict: 'id' })

    if (error) return { error: error.message }

    revalidatePath('/profile')
    return { success: 'Profile updated successfully' }
  } catch (e) {
    console.error('updateProfile error:', e)
    return { error: 'An unexpected error occurred. Please try again.' }
  }
}

async function verifyAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'admin') return { error: 'Forbidden: admin access required' }
  return { user }
}

export async function adminCreateUser(data: { email: string, password?: string, full_name: string, role: string }) {
  const authCheck = await verifyAdmin()
  if (authCheck.error) return { error: authCheck.error }

  const adminClient = createAdminClient()
  
  // 1. Create Auth User
  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email: data.email,
    password: data.password || Math.random().toString(36).slice(-12), // Auto-gen if missing
    email_confirm: true,
    user_metadata: { full_name: data.full_name, role: data.role }
  })

  if (authError) return { error: authError.message }

  // 2. Profile is auto-created by DB trigger, update role & full_name cleanly
  const { error: profileError } = await adminClient
    .from('profiles')
    .update({ role: data.role as any, full_name: data.full_name })
    .eq('id', authData.user.id)

  if (profileError) return { error: profileError.message }

  revalidatePath('/admin/users')
  return { success: true }
}

export async function adminUpdateUser(
  id: string,
  data: {
    full_name?: string
    role?: string
    is_verified?: boolean
    phone?: string
    address_line?: string
    city?: string
    state?: string
    zip_code?: string
  }
) {
  const authCheck = await verifyAdmin()
  if (authCheck.error) return { error: authCheck.error }

  const adminClient = createAdminClient()

  const payload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  }
  if (data.full_name !== undefined) payload.full_name = data.full_name.trim()
  if (data.role !== undefined) payload.role = data.role
  if (data.is_verified !== undefined) payload.is_verified = data.is_verified
  if (data.phone !== undefined) payload.phone = data.phone.trim() || null
  if (data.address_line !== undefined) payload.address_line = data.address_line.trim() || null
  if (data.city !== undefined) payload.city = data.city.trim() || null
  if (data.state !== undefined) payload.state = data.state.trim() || null
  if (data.zip_code !== undefined) payload.zip_code = data.zip_code.trim() || null

  const { error } = await adminClient
    .from('profiles')
    .update(payload)
    .eq('id', id)

  if (error) return { error: error.message }

  // Keep auth user_metadata role in sync when role changes
  if (data.role !== undefined) {
    try {
      await adminClient.auth.admin.updateUserById(id, {
        user_metadata: { role: data.role, ...(data.full_name ? { full_name: data.full_name.trim() } : {}) },
      })
    } catch {
      // Non-blocking sync
    }
  }

  revalidatePath('/admin/users')
  revalidatePath(`/admin/users/${id}`)
  return { success: true }
}

export async function deleteAccount() {
  try {
    const supabase = await createClient()
    const adminClient = await createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'Unauthorized' }

    // 1. Delete user from Supabase Auth (this will cascade delete the profile due to FK)
    const { error } = await adminClient.auth.admin.deleteUser(user.id)

    if (error) return { error: error.message }

    // 2. Sign out on server side (clear cookies)
    await supabase.auth.signOut()

    return { success: true }
  } catch (e) {
    console.error('deleteAccount error:', e)
    return { error: 'An unexpected error occurred. Please try again.' }
  }
}
