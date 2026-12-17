'use client'
import { useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { Festive, FestiveChoices } from './festive'

const useClient = () => useState(() => createBrowserClient())[0]
export function FestiveDecor() { return <Festive client={useClient()} /> }
export function FestiveSettings() { return <FestiveChoices client={useClient()} /> }
