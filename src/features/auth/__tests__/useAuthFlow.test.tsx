// @vitest-environment jsdom
import {act,renderHook} from '@testing-library/react'
import {describe,it,expect,vi} from 'vitest'
import {useAuthFlow,type AuthServices} from '../useAuthFlow.ts'
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}))
const event={preventDefault:()=>{}} as React.FormEvent
function setup(initialMode:'signin'|'signup'|'forgot'='signin'){
 const api:AuthServices={signIn:vi.fn().mockResolvedValue({error:null}),signUp:vi.fn().mockResolvedValue({error:null}),requestPasswordReset:vi.fn().mockResolvedValue({error:null})},close=vi.fn()
 const hook=renderHook(()=>useAuthFlow({onClose:close,initialMode,services:api}))
 act(()=>{hook.result.current.setEmail(' player@example.com ');hook.result.current.setPassword('abcdef');hook.result.current.setUsername(' Brasa ');hook.result.current.setCaptchaToken('test-token')})
 return {...hook,api,close}
}
describe('shared access flow',()=>{
 it('requires both legal acceptances before registering and normalizes the username',async()=>{const h=setup('signup');act(()=>h.result.current.setPassword('Abc12!'));await act(()=>h.result.current.submit(event));expect(h.api.signUp).not.toHaveBeenCalled();act(()=>h.result.current.setAccepted({terms:true}));await act(()=>h.result.current.submit(event));expect(h.api.signUp).not.toHaveBeenCalled();act(()=>h.result.current.setAccepted({terms:true,privacy:true}));await act(()=>h.result.current.submit(event));expect(h.api.signUp).toHaveBeenCalledWith('player@example.com','Abc12!','brasa','test-token');expect(h.result.current.signedUp).toBe(true);expect(h.close).not.toHaveBeenCalled()})
 it('closes only after successful sign-in',async()=>{const h=setup();await act(()=>h.result.current.submit(event));expect(h.close).toHaveBeenCalledTimes(1);expect(h.result.current.password).toBe('')})
 it('invalidates a consumed challenge on service errors and keeps the email',async()=>{const h=setup();vi.mocked(h.api.signIn).mockResolvedValueOnce({error:'Invalid credentials'});await act(()=>h.result.current.submit(event));expect(h.result.current.error).toBe('Invalid credentials');expect(h.result.current.captchaToken).toBeNull();expect(h.result.current.email).toContain('player@example.com');await act(()=>h.result.current.submit(event));expect(h.api.signIn).toHaveBeenCalledTimes(1)})
 it('recovers from thrown requests without leaving the form busy',async()=>{const h=setup();vi.mocked(h.api.signIn).mockRejectedValueOnce(new Error('offline'));await act(()=>h.result.current.submit(event));expect(h.result.current.busy).toBe(false);expect(h.result.current.error).toBe('auth_connection_error');expect(h.result.current.captchaToken).toBeNull()})
 it('does not submit twice or apply a late response after switching mode',async()=>{const h=setup();let resolve!:(result:{error:null})=>void;vi.mocked(h.api.signIn).mockImplementationOnce(()=>new Promise(r=>{resolve=r}));let pending!:Promise<void>;act(()=>{pending=h.result.current.submit(event);void h.result.current.submit(event)});expect(h.api.signIn).toHaveBeenCalledTimes(1);act(()=>h.result.current.switchMode('signup'));await act(async()=>{resolve({error:null});await pending});expect(h.close).not.toHaveBeenCalled();expect(h.result.current.mode).toBe('signup');expect(h.result.current.password).toBe('')})
 it('blocks a sign-up whose password misses the policy and says so in the user\'s language',async()=>{const h=setup('signup');act(()=>h.result.current.setAccepted({terms:true,privacy:true}));act(()=>h.result.current.setPassword('abcABC12'));await act(()=>h.result.current.submit(event));expect(h.api.signUp).not.toHaveBeenCalled();expect(h.result.current.error).toBe('auth_password_weak')})
 it('translates the server\'s weak-password rejection instead of showing its English text',async()=>{const h=setup('signup');vi.mocked(h.api.signUp).mockResolvedValueOnce({error:'weak_password'});act(()=>{h.result.current.setAccepted({terms:true,privacy:true});h.result.current.setPassword('Abc12!')});await act(()=>h.result.current.submit(event));expect(h.result.current.error).toBe('auth_password_weak')})
 it('still signs in with an older password that predates the policy',async()=>{const h=setup();await act(()=>h.result.current.submit(event));expect(h.api.signIn).toHaveBeenCalledWith('player@example.com','abcdef','test-token')})
 it('uses the same neutral confirmation for password recovery',async()=>{const h=setup('forgot');await act(()=>h.result.current.submit(event));expect(h.api.requestPasswordReset).toHaveBeenCalledWith('player@example.com','test-token');expect(h.result.current.resetSent).toBe(true)})
})
