import { describe, expect, it } from 'vitest'
import { fileIcon, filePath, fileSize } from './files'

describe('files', () => {
  it('chemin nettoyé (accents, espaces)', () => {
    expect(filePath('b1', 'Devis été 2026.pdf', 5)).toBe('b1/5-Devis_ete_2026.pdf')
  })
  it('taille lisible', () => {
    expect(fileSize(500)).toBe('500 o')
    expect(fileSize(2048)).toBe('2 Ko')
    expect(fileSize(3 * 1024 * 1024)).toBe('3,0 Mo')
  })
  it('icône selon le type', () => {
    expect(fileIcon('a.PDF')).toBe('📕')
    expect(fileIcon('x', 'image/png')).toBe('🖼️')
  })
})
