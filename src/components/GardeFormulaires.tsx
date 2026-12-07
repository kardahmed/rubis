'use client'

import { useEffect } from 'react'

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const EN_ERREUR = '.message.erreur, .erreur-champ, [aria-invalid="true"]'

// Pour tous les formulaires de Rubis :
// 1. Une erreur à l'enregistrement ne vide plus le formulaire (les menus gardent leur choix).
// 2. L'erreur qui parle d'une case (« Saisis la part dépensée en pub… ») s'affiche sous cette case, la case en rouge.
export function GardeFormulaires() {
  useEffect(() => {
    // 1. React vide le formulaire après chaque envoi : on ne le laisse faire que si l'envoi a réussi.
    const autorises = new WeakSet<HTMLFormElement>()
    const surReset = (e: Event) => {
      const form = e.target
      if (!(form instanceof HTMLFormElement)) return
      if (autorises.has(form)) {
        autorises.delete(form)
        return
      }
      e.preventDefault()
      window.setTimeout(() => {
        if (!form.isConnected || form.querySelector(EN_ERREUR)) return
        autorises.add(form)
        form.reset()
      }, 120)
    }
    document.addEventListener('reset', surReset, true)

    // 2. L'erreur sous sa case.
    const copies = new Map<HTMLElement, { copie: HTMLElement; champ: HTMLElement; texte: string }>()
    const nettoyer = () => {
      for (const [message, { copie, champ }] of copies) {
        if (!message.isConnected) {
          copie.remove()
          champ.removeAttribute('aria-invalid')
          copies.delete(message)
        }
      }
    }
    const placer = () => {
      nettoyer()
      document.querySelectorAll<HTMLElement>('form .message.erreur').forEach((message) => {
        const deja = copies.get(message)
        if (deja && deja.texte === message.textContent) return
        if (deja) {
          deja.copie.remove()
          deja.champ.removeAttribute('aria-invalid')
          copies.delete(message)
          message.style.display = ''
        }
        if (message.dataset.place === message.textContent) return
        const form = message.closest('form')
        if (!form) return
        const texte = sansAccents(message.textContent ?? '')
        let meilleur: { label: HTMLLabelElement; long: number } | null = null
        form.querySelectorAll<HTMLLabelElement>('label[for]').forEach((label) => {
          const nom = sansAccents(label.textContent ?? '').replace(/\(.*\)/, '').trim()
          if (nom.length >= 4 && texte.includes(nom) && (!meilleur || nom.length > meilleur.long)) meilleur = { label, long: nom.length }
        })
        const choisi = meilleur as { label: HTMLLabelElement; long: number } | null
        const champ = choisi ? (document.getElementById(choisi.label.htmlFor) as HTMLElement | null) : null
        if (!champ || champ.getAttribute('aria-invalid') === 'true') {
          message.dataset.place = message.textContent ?? ''
          return
        }
        const bloc = (champ.closest('.champ') as HTMLElement | null) ?? champ
        const copie = document.createElement('p')
        copie.className = 'erreur-champ'
        copie.textContent = message.textContent
        bloc.insertAdjacentElement('afterend', copie)
        champ.setAttribute('aria-invalid', 'true')
        message.style.display = 'none'
        copies.set(message, { copie, champ, texte: message.textContent ?? '' })
        const corrige = () => {
          copie.remove()
          champ.removeAttribute('aria-invalid')
          champ.removeEventListener('input', corrige)
          champ.removeEventListener('change', corrige)
        }
        champ.addEventListener('input', corrige)
        champ.addEventListener('change', corrige)
      })
    }
    // 3. Les bulles du navigateur (en anglais, « Please fill out this field ») deviennent nos messages, sous la case.
    const messageDe = (c: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
      const v = c.validity
      if (v.valueMissing) return c instanceof HTMLSelectElement ? 'Choisis une valeur dans la liste.' : 'Remplis cette case.'
      if (v.rangeUnderflow) return `Au moins ${(c as HTMLInputElement).min}.`
      if (v.rangeOverflow) return `Au plus ${(c as HTMLInputElement).max}.`
      if (v.typeMismatch) return c.type === 'email' ? 'Saisis une adresse e-mail valable.' : c.type === 'url' ? 'Saisis une adresse qui commence par https://.' : 'Cette valeur n’est pas au bon format.'
      if (v.tooShort || v.tooLong) return 'La longueur de cette valeur ne va pas.'
      if (v.customError) return c.validationMessage
      return 'Cette valeur ne va pas.'
    }
    let premier = true
    const surInvalide = (e: Event) => {
      const c = e.target
      if (!(c instanceof HTMLInputElement || c instanceof HTMLSelectElement || c instanceof HTMLTextAreaElement)) return
      e.preventDefault()
      const bloc = (c.closest('.champ') as HTMLElement | null) ?? c
      bloc.parentElement?.querySelectorAll(`p.erreur-champ[data-pour="${c.name || c.id}"]`).forEach((x) => x.remove())
      const p = document.createElement('p')
      p.className = 'erreur-champ'
      p.dataset.pour = c.name || c.id
      p.textContent = messageDe(c)
      bloc.insertAdjacentElement('afterend', p)
      c.setAttribute('aria-invalid', 'true')
      const corrige = () => {
        p.remove()
        c.removeAttribute('aria-invalid')
        c.removeEventListener('input', corrige)
        c.removeEventListener('change', corrige)
      }
      c.addEventListener('input', corrige)
      c.addEventListener('change', corrige)
      if (premier) {
        premier = false
        c.focus({ preventScroll: true })
        c.scrollIntoView({ block: 'center', behavior: 'smooth' })
        window.setTimeout(() => (premier = true), 300)
      }
    }
    document.addEventListener('invalid', surInvalide, true)

    const observateur = new MutationObserver(placer)
    observateur.observe(document.body, { childList: true, subtree: true })
    placer()
    return () => {
      document.removeEventListener('reset', surReset, true)
      document.removeEventListener('invalid', surInvalide, true)
      observateur.disconnect()
    }
  }, [])
  return null
}
