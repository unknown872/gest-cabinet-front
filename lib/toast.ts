import {showToast} from 'nextjs-toast-notify'

export function showSuccessToast(message: string) {
    showToast.success(message, {
        duration: 3500,
        position: 'top-right',
        transition: 'bounceIn',
    })
}
