import React from 'react'
import logo from '../assets/brand/maybi-logo.webp'
import mark from '../assets/brand/maybi-mark.png'

export function BrandLogo({compact = false, decorative = false}) {
  return <img
    className={compact ? 'maybi-mark' : 'maybi-logo'}
    src={compact ? mark : logo}
    width={compact ? 180 : 691}
    height={compact ? 180 : 437}
    alt={decorative ? '' : 'Maybi Men’s Hair System'}
  />
}
