export function MedicabBrand({className = ''}: {className?: string}) {
    return (
        <img
            src="/medicab-logo.svg"
            alt="MédiCab"
            width={240}
            height={120}
            className={className}
        />
    )
}
