'use client'
import { useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { Festive, FestiveBanner, FestiveChoices } from './festive'

const useClient = () => useState(() => createBrowserClient())[0]
export function FestiveDecor() { return <Festive client={useClient()} /> }
/** Déborde sur la marge (p-6) de la page pour toucher les bords. */
export function FestiveTop() { return <div className="-mx-3 sm:-mx-4 md:-mx-6 has-[.festive-banner]:-mt-3 sm:has-[.festive-banner]:-mt-4 md:has-[.festive-banner]:-mt-6 has-[.festive-banner]:mb-4 md:has-[.festive-banner]:mb-6"><FestiveBanner client={useClient()} /></div> }
export function FestiveSettings() { return <FestiveChoices client={useClient()} /> }
