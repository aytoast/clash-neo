import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Radio,
  RadioGroup,
  Textarea
} from '@heroui/react'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { saveLocalRules } from '@renderer/utils/ipc'
import { parseLocalRule, LOCAL_RULE_TYPES } from '../../../../shared/local-rules'
import type { LocalRuleEditor } from '../../../../shared/local-config'

interface Props {
  index: number | null
  insertAt?: number
  initialValue?: string
  data: LocalRuleEditor
  onClose: () => void
  onSaved: () => void
}

const RuleEditorModal: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const { index, data, onClose, onSaved } = props
  const original = index === null ? undefined : data.rules[index]
  const initialValue = original ?? props.initialValue
  const initial = initialValue
    ? parseLocalRule(initialValue)
    : {
        type: 'DOMAIN-SUFFIX',
        payload: '',
        target: data.outbounds.includes('PROXY') ? 'PROXY' : 'DIRECT',
        options: []
      }
  const [form, setForm] = useState(initial)
  const insertAt = props.insertAt ?? data.rules.length
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const types = [...new Set([...LOCAL_RULE_TYPES, form.type])]
  const targets = form.type === 'SUB-RULE' ? data.subRules : data.outbounds
  const supportsResolve = [
    'GEOIP',
    'IP-ASN',
    'IP-CIDR',
    'IP-CIDR6',
    'IP-SUFFIX',
    'RULE-SET'
  ].includes(form.type)
  const supportsSource = ['GEOIP', 'IP-ASN', 'IP-CIDR', 'IP-CIDR6', 'IP-SUFFIX'].includes(form.type)
  const save = async (): Promise<void> => {
    setSaving(true)
    setError('')
    try {
      if (!form.target || !targets.includes(form.target)) {
        throw new Error(t('rules.editor.invalidTarget', 'Please select a valid target'))
      }
      if (form.type !== 'MATCH' && !form.payload.trim()) {
        throw new Error(t('rules.editor.payloadRequired', 'Rule payload cannot be empty'))
      }
      const value =
        original && form.options.length <= 1 && JSON.stringify(form) === JSON.stringify(initial)
          ? original
          : [
              form.type,
              ...(form.type === 'MATCH' ? [] : [form.payload.trim()]),
              form.target,
              ...form.options.slice(0, 1)
            ].join(',')
      if (
        index === null &&
        (!Number.isInteger(insertAt) || insertAt < 0 || insertAt > data.rules.length)
      ) {
        throw new Error(t('rules.editor.invalidInsertIndex', 'Invalid insert position'))
      }
      await saveLocalRules(
        { action: index === null ? 'add' : 'edit', index: index ?? insertAt, value },
        data.rules
      )
      onSaved()
      onClose()
    } catch (error) {
      setError(String(error))
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal
      isOpen
      size="md"
      backdrop="blur"
      scrollBehavior="inside"
      isDismissable={!saving}
      isKeyboardDismissDisabled={saving}
      onClose={onClose}
      classNames={{ backdrop: 'top-[32px]' }}
    >
      <ModalContent>
        <ModalHeader>
          {index === null
            ? t('rules.editor.addTitle', 'Add Rule')
            : t('rules.editor.editTitle', 'Edit Rule')}
        </ModalHeader>
        <ModalBody>
          <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              size="sm"
              label={t('rules.form.type', 'Type')}
              disallowEmptySelection
              selectedKeys={[form.type]}
              onSelectionChange={(keys) => {
                const type = String(Array.from(keys)[0] || form.type)
                if (type === form.type) return
                setForm((current) => ({
                  ...current,
                  type,
                  options: [],
                  payload: '',
                  target:
                    type === 'SUB-RULE'
                      ? ''
                      : data.outbounds.includes(current.target)
                        ? current.target
                        : 'DIRECT'
                }))
              }}
            >
              {types.map((type) => (
                <SelectItem key={type}>{type}</SelectItem>
              ))}
            </Select>
            <Select
              size="sm"
              label={
                form.type === 'SUB-RULE'
                  ? t('rules.editor.subRule', 'Sub-rule')
                  : t('rules.form.route', 'Route')
              }
              selectedKeys={form.target ? [form.target] : []}
              onSelectionChange={(keys) =>
                setForm({ ...form, target: String(Array.from(keys)[0] || '') })
              }
            >
              {[...new Set([...targets, ...(form.target ? [form.target] : [])])].map((name) => (
                <SelectItem key={name}>{name}</SelectItem>
              ))}
            </Select>
            {form.type === 'RULE-SET' ? (
              <Select
                size="sm"
                className="sm:col-span-2"
                label={t('rules.editor.ruleSet', 'Rule Set')}
                selectedKeys={form.payload ? [form.payload] : []}
                onSelectionChange={(keys) =>
                  setForm({ ...form, payload: String(Array.from(keys)[0] || '') })
                }
              >
                {[
                  ...new Set([
                    ...Object.keys(data.ruleProviders),
                    ...(form.payload ? [form.payload] : [])
                  ])
                ].map((name) => (
                  <SelectItem key={name}>{name}</SelectItem>
                ))}
              </Select>
            ) : (
              form.type !== 'MATCH' && (
                <Textarea
                  size="sm"
                  className="sm:col-span-2 font-mono"
                  label={
                    ['AND', 'OR', 'NOT', 'SUB-RULE'].includes(form.type)
                      ? t('rules.editor.expression', 'Match Expression')
                      : t('rules.form.rule', 'Rule')
                  }
                  minRows={2}
                  value={form.payload}
                  onValueChange={(payload) => setForm({ ...form, payload })}
                />
              )
            )}
            {(supportsResolve || supportsSource) && (
              <RadioGroup
                className="sm:col-span-2"
                label={t('rules.editor.matchMode', 'Match Options')}
                size="sm"
                orientation="horizontal"
                classNames={{ wrapper: 'gap-x-6 gap-y-3' }}
                value={form.options[0] || 'default'}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    options: value === 'default' ? [] : [value]
                  }))
                }
              >
                <Radio value="default">{t('rules.editor.optionDefault', 'Default')}</Radio>
                {supportsResolve && (
                  <Radio value="no-resolve">
                    {t('rules.editor.optionNoResolve', 'No Resolve')}
                  </Radio>
                )}
                {supportsSource && (
                  <Radio value="src">{t('rules.editor.optionSrc', 'Match Source')}</Radio>
                )}
              </RadioGroup>
            )}
          </fieldset>
          {error && (
            <div role="alert" className="text-sm text-danger wrap-break-word">
              {error}
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" isDisabled={saving} onPress={onClose}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button
            size="sm"
            color="primary"
            isLoading={saving}
            isDisabled={saving}
            onPress={() => save()}
          >
            {t('common.save', 'Save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
export default RuleEditorModal
